import { TodoItem, PollingResponse } from '../types/api';
import { EventEmitter } from 'events';

/**
 * PollingService - Handles periodic API polling and data management
 */
export class PollingService extends EventEmitter {
  private readonly apiUrl: string;
  private readonly intervalMs: number;
  private intervalId: NodeJS.Timeout | null = null;
  private lastResponse: TodoItem | null = null;
  private isRunning: boolean = false;
  private retryCount: number = 0;
  private readonly maxRetries: number = 3;

  constructor(
    apiUrl: string = 'https://jsonplaceholder.typicode.com/todos/1',
    intervalMs: number = 3000
  ) {
    super();
    this.apiUrl = apiUrl;
    this.intervalMs = intervalMs;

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
  public getStatus(): { isRunning: boolean; lastResponse: TodoItem | null; retryCount: number } {
    return {
      isRunning: this.isRunning,
      lastResponse: this.lastResponse,
      retryCount: this.retryCount
    };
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
          'Content-Type': 'application/json',
          'User-Agent': 'Teams-Bot-Polling-Service/1.0'
        }
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data: TodoItem = await response.json();
      console.log('PollingService: Successfully fetched data:', JSON.stringify(data));

      // Reset retry count on successful poll
      this.retryCount = 0;

      // Check if data has changed
      const hasChanged = this.hasDataChanged(data);

      // Update last response
      this.lastResponse = data;

      // Create polling response object
      const pollingResponse: PollingResponse = {
        data,
        timestamp: new Date(),
        success: true
      };

      // Emit events for listeners
      this.emit('data', pollingResponse);

      if (hasChanged) {
        console.log('PollingService: Data has changed, emitting update event');
        this.emit('dataChanged', pollingResponse);
      }

    } catch (error) {
      this.retryCount++;
      console.error(`PollingService: Poll failed (attempt ${this.retryCount}/${this.maxRetries}):`, error);

      const pollingResponse: PollingResponse = {
        data: this.lastResponse || {} as TodoItem,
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
   * Check if the fetched data has changed from the last response
   */
  private hasDataChanged(newData: TodoItem): boolean {
    if (!this.lastResponse) {
      return true; // First time data fetch
    }

    return (
      this.lastResponse.id !== newData.id ||
      this.lastResponse.title !== newData.title ||
      this.lastResponse.completed !== newData.completed ||
      this.lastResponse.userId !== newData.userId
    );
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