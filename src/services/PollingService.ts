import { Activity, PollingResponse } from '../types/api';
import { EventEmitter } from 'events';
import { ActionHandler } from './ActionHandler';

/**
 * PollingService - Handles periodic API polling and data management
 */
export class PollingService extends EventEmitter {
  private readonly apiUrl: string;
  private readonly intervalMs: number;
  private intervalId: NodeJS.Timeout | null = null;
  private lastResponse: Activity[] | null = null;
  private isRunning: boolean = false;
  private retryCount: number = 0;
  private readonly maxRetries: number = 3;
  public readonly actionHandler: ActionHandler;

  constructor(
    apiUrl: string = 'https://fakerestapi.azurewebsites.net/api/v1/Activities',
    intervalMs: number = 10000
  ) {
    super();
    this.apiUrl = apiUrl;
    this.intervalMs = intervalMs;
    this.actionHandler = new ActionHandler();

    console.log(`PollingService initialized with URL: ${this.apiUrl}, interval: ${this.intervalMs}ms`);
  }

  /**
   * Start the polling mechanism
   */
  public start(): void {
    if (this.isRunning) {
      console.log('PollingService: Already running');
      return;
    }

    console.log('PollingService: Starting polling...');
    this.isRunning = true;
    this.retryCount = 0;

    // Start immediate first poll
    this.poll();

    // Set up interval polling
    this.intervalId = setInterval(() => {
      this.poll();
    }, this.intervalMs);
  }

  /**
   * Stop the polling mechanism
   */
  public stop(): void {
    if (!this.isRunning) {
      console.log('PollingService: Already stopped');
      return;
    }

    console.log('PollingService: Stopping polling...');
    this.isRunning = false;

    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  /**
   * Get the current running status
   */
  public getStatus(): { isRunning: boolean; lastResponse: Activity[] | null; retryCount: number } {
    return {
      isRunning: this.isRunning,
      lastResponse: this.lastResponse,
      retryCount: this.retryCount
    };
  }

  /**
   * Trigger an immediate poll operation (used after activity updates)
   */
  public triggerImmediatePoll(): void {
    if (this.isRunning) {
      console.log('PollingService: Triggering immediate poll after activity update...');
      this.poll();
    } else {
      console.log('PollingService: Cannot trigger immediate poll - service is not running');
    }
  }

  /**
   * Execute a single poll operation
   */
  private async poll(): Promise<void> {
    try {
      console.log(`PollingService: Polling ${this.apiUrl}...`);

      const response = await fetch(this.apiUrl, {
        method: 'GET',
        headers: {
          'accept': 'application/json; v=1.0',
          'User-Agent': 'Teams-Bot-Polling-Service/1.0'
        }
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      console.log('PollingService: Successfully fetched raw data:', JSON.stringify(data));

      const validatedData = this.normalizeResponse(data);
      console.log(`PollingService: Validated ${validatedData.length} activities`);

      // Reset retry count on successful poll
      this.retryCount = 0;

      // Check if data has changed compared to the last delivered payload
      const hasChanged = this.hasDataChanged(validatedData);

      // Create polling response object
      const pollingResponse: PollingResponse = {
        data: validatedData,
        timestamp: new Date(),
        success: true
      };

      // Emit events for listeners
      this.emit('data', pollingResponse);

      if (hasChanged) {
        console.log('PollingService: Data has changed, emitting update event and waiting for delivery confirmation');

        let deliveryMarked = false;
        const markAsDelivered = (wasDelivered: boolean = true) => {
          if (deliveryMarked) {
            return;
          }

          if (wasDelivered) {
            this.lastResponse = validatedData;
            deliveryMarked = true;
            console.log('PollingService: Delivery confirmed, activities marked as processed');
          } else {
            console.warn('PollingService: Delivery not confirmed, keeping activities pending');
          }
        };

        const hadListeners = this.emit('dataChanged', pollingResponse, markAsDelivered);

        if (!hadListeners) {
          console.warn('PollingService: No listeners for dataChanged event, activities remain pending');
        }
      } else {
        this.lastResponse = validatedData;
      }

    } catch (error) {
      this.retryCount++;
      console.error(`PollingService: Poll failed (attempt ${this.retryCount}/${this.maxRetries}):`, error);

      const pollingResponse: PollingResponse = {
        data: this.lastResponse || [],
        timestamp: new Date(),
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };

      this.emit('error', pollingResponse);

      // Implement exponential backoff for retries
      if (this.retryCount >= this.maxRetries) {
        console.error('PollingService: Max retries reached, continuing with normal interval');
        this.retryCount = 0;
      }
    }
  }

  /**
   * Normalize different API response shapes into Activity[]
   */
  private normalizeResponse(data: unknown): Activity[] {
    if (data === null || data === undefined) {
      console.warn('PollingService: Received empty polling payload');
      return [];
    }

    const asArray = Array.isArray(data) ? data : [data];

    if (asArray.length === 0) {
      console.log('PollingService: Received empty activity list from API');
      return [];
    }

    const activities: Activity[] = [];

    for (const item of asArray) {
      const activity = this.transformToActivity(item);
      if (!activity) {
        console.warn('PollingService: Skipping item with missing required fields');
        continue;
      }
      activities.push(activity);
    }

    if (activities.length === 0) {
      console.log('PollingService: No valid activities found in API response');
      return [];
    }

    // Filter only pending activities (completed === false)
    const pendingActivities = activities.filter(activity => !activity.completed);
    console.log(`PollingService: Filtered ${pendingActivities.length} pending activities from ${activities.length} total`);

    if (pendingActivities.length === 0) {
      console.log('PollingService: No pending activities to process');
      return [];
    }

    // Filter out already processed activities
    const unprocessedActivities = this.actionHandler.filterActivities(pendingActivities);
    console.log(`PollingService: ${unprocessedActivities.length} activities after filtering processed ones`);

    return unprocessedActivities;
  }

  /**
   * Convert a single item into an Activity shape if possible
   */
  private transformToActivity(item: unknown): Activity | null {
    if (!this.isRecord(item)) {
      return null;
    }

    const rawId = item.id;
    const rawTitle = item.title;

    if (rawId === undefined || rawTitle === undefined) {
      return null;
    }

    const id = typeof rawId === 'number' ? rawId : Number(rawId);
    if (!Number.isFinite(id)) {
      return null;
    }

    const title = String(rawTitle).trim();
    if (title.length === 0) {
      return null;
    }

    let completed: boolean;
    if (typeof item.completed === 'boolean') {
      completed = item.completed;
    } else if (typeof item.completed === 'string') {
      completed = item.completed.toLowerCase() === 'true';
    } else {
      completed = false;
    }

    const dueDate = this.resolveDueDate(item);

    return {
      id,
      title,
      completed,
      dueDate
    };
  }

  /**
   * Determine a usable due date string for an activity
   */
  private resolveDueDate(item: Record<string, unknown>): string {
    const candidates = ['dueDate', 'due', 'deadline'];

    for (const key of candidates) {
      const value = item[key];
      if (typeof value === 'string' && value.trim().length > 0) {
        const parsed = new Date(value);
        return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
      }

      if (typeof value === 'number' && Number.isFinite(value)) {
        return new Date(value).toISOString();
      }
    }

    return '1970-01-01T00:00:00.000Z';
  }

  /**
   * Type guard for generic object records
   */
  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
  }

  /**
   * Check if the fetched data has changed from the last response
   */
  private hasDataChanged(newData: Activity[]): boolean {
    if (!this.lastResponse) {
      return true; // First time data fetch
    }

    // Validate that both responses are arrays
    if (!Array.isArray(this.lastResponse)) {
      console.warn('PollingService: lastResponse is not an array, treating as changed');
      return true;
    }

    if (!Array.isArray(newData)) {
      console.warn('PollingService: newData is not an array, treating as changed');
      return true;
    }

    // Check if array lengths differ
    if (this.lastResponse.length !== newData.length) {
      return true;
    }

    // Sort both arrays by ID for consistent comparison
    const sortedOld = [...this.lastResponse].sort((a, b) => a.id - b.id);
    const sortedNew = [...newData].sort((a, b) => a.id - b.id);

    // Compare each activity in the sorted arrays
    for (let i = 0; i < sortedOld.length; i++) {
      const oldActivity = sortedOld[i];
      const newActivity = sortedNew[i];

      if (
        oldActivity.id !== newActivity.id ||
        oldActivity.title !== newActivity.title ||
        oldActivity.completed !== newActivity.completed ||
        oldActivity.dueDate !== newActivity.dueDate
      ) {
        return true;
      }
    }

    return false; // No changes detected
  }

  /**
   * Graceful shutdown
   */
  public async shutdown(): Promise<void> {
    console.log('PollingService: Initiating graceful shutdown...');
    this.stop();

    // Wait a moment for any pending operations
    await new Promise(resolve => setTimeout(resolve, 100));

    // Remove all listeners
    this.removeAllListeners();

    console.log('PollingService: Shutdown complete');
  }
}
