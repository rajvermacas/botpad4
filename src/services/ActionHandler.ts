import { EventEmitter } from 'events';
import { Activity } from '../types/api';

/**
 * ActionHandler - Manages approved/rejected activities
 */
export class ActionHandler extends EventEmitter {
  private processedActivities: Set<number> = new Set();
  private actionLog: Array<{ activityId: number; action: string; timestamp: Date }> = [];

  constructor() {
    super();
    console.log('ActionHandler: Initialized');
  }

  /**
   * Update activity status on the server via API
   */
  private async updateActivityOnServer(activityId: number, action: string): Promise<void> {
    const url = `https://fakerestapi.azurewebsites.net/api/v1/Activities/${activityId}`;
    const status = action === 'approve' ? 'approved' : 'rejected';

    const payload = {
      id: activityId,
      title: `Activity ${activityId}`,
      dueDate: new Date().toISOString(),
      completed: true,
      status: status
    };

    console.log(`ActionHandler: Updating activity ${activityId} on server with status: ${status}`);

    try {
      const response = await fetch(url, {
        method: 'PUT',
        headers: {
          'accept': 'text/plain; v=1.0',
          'Content-Type': 'application/json; v=1.0'
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      console.log(`ActionHandler: Successfully updated activity ${activityId} on server`);
    } catch (error) {
      console.error(`ActionHandler: Failed to update activity ${activityId} on server:`, error);
      throw error; // Re-throw to handle in calling method
    }
  }

  /**
   * Process an action (approve/reject) for an activity
   */
  public async processAction(action: string, activityId: number | string): Promise<void> {
    const normalizedId = this.normalizeActivityId(activityId);
    if (!Number.isFinite(normalizedId)) {
      console.warn(`ActionHandler: Skipping ${action} - invalid activity ID '${activityId}'`);
      return;
    }

    console.log(`ActionHandler: Processing ${action} for activity ID ${normalizedId}`);

    // Check if already processed
    if (this.processedActivities.has(normalizedId)) {
      console.log(`ActionHandler: Activity ${normalizedId} already processed`);
      return;
    }

    try {
      // First, update the activity on the server
      await this.updateActivityOnServer(normalizedId, action);

      // Mark as processed locally only after successful server update
      this.processedActivities.add(normalizedId);

      // Log the action
      const logEntry = { activityId: normalizedId, action, timestamp: new Date() };
      this.actionLog.push(logEntry);

      console.log(`ActionHandler: ${action === 'approve' ? 'Approved' : 'Rejected'} activity ${normalizedId}`);

      // Emit event for listeners
      this.emit('activityProcessed', {
        activityId: normalizedId,
        action,
        timestamp: new Date()
      });
    } catch (error) {
      console.error(`ActionHandler: Failed to process ${action} for activity ${normalizedId}:`, error);
      throw error; // Re-throw to let the caller handle the error
    }
  }

  /**
   * Process bulk actions (bulk_approve/bulk_reject) for multiple activities
   */
  public async processBulkAction(action: string, activityIds: Array<number | string>): Promise<void> {
    const normalizedIds = activityIds
      .map(id => this.normalizeActivityId(id))
      .filter((id): id is number => Number.isFinite(id));

    console.log(`ActionHandler: Processing bulk ${action} for ${normalizedIds.length} activities: [${normalizedIds.join(', ')}]`);

    // Extract the base action (remove 'bulk_' prefix)
    const baseAction = action.replace('bulk_', '');
    let processedCount = 0;
    let skippedCount = 0;
    let failedCount = 0;

    for (const activityId of normalizedIds) {
      // Check if already processed
      if (this.processedActivities.has(activityId)) {
        console.log(`ActionHandler: Activity ${activityId} already processed (skipping)`);
        skippedCount++;
        continue;
      }

      try {
        // First, update the activity on the server
        await this.updateActivityOnServer(activityId, baseAction);

        // Mark as processed locally only after successful server update
        this.processedActivities.add(activityId);

        // Log the action
        const logEntry = { activityId, action: baseAction, timestamp: new Date() };
        this.actionLog.push(logEntry);

        processedCount++;
        console.log(`ActionHandler: Bulk ${baseAction} - successfully processed activity ${activityId}`);
      } catch (error) {
        console.error(`ActionHandler: Bulk ${baseAction} - failed to process activity ${activityId}:`, error);
        failedCount++;
        // Continue with other activities even if one fails
      }
    }

    console.log(`ActionHandler: Bulk ${baseAction} completed - ${processedCount} processed, ${skippedCount} skipped, ${failedCount} failed`);

    // Emit bulk event for listeners
    this.emit('bulkActivityProcessed', {
      activityIds,
      action: baseAction,
      processedCount,
      skippedCount,
      failedCount,
      timestamp: new Date()
    });
  }

  /**
   * Check if an activity should be filtered out
   */
  public shouldFilterActivity(activityId: number): boolean {
    return this.processedActivities.has(activityId);
  }

  /**
   * Filter activities to remove processed ones
   */
  public filterActivities(activities: Activity[]): Activity[] {
    const filtered = activities.filter(activity => !this.shouldFilterActivity(activity.id));
    console.log(`ActionHandler: Filtered ${activities.length - filtered.length} processed activities`);
    return filtered;
  }

  /**
   * Get action log
   */
  public getActionLog(): Array<{ activityId: number; action: string; timestamp: Date }> {
    return [...this.actionLog];
  }

  /**
   * Clear processed activities
   */
  public clearProcessed(): void {
    console.log(`ActionHandler: Clearing ${this.processedActivities.size} processed activities`);
    this.processedActivities.clear();
  }

  /**
   * Get processed activity IDs
   */
  public getProcessedIds(): number[] {
    return Array.from(this.processedActivities);
  }

  /**
   * Normalize activity identifiers received from adaptive card payloads
   */
  private normalizeActivityId(activityId: number | string): number {
    if (typeof activityId === 'number') {
      return activityId;
    }

    const parsed = Number(activityId);

    if (!Number.isFinite(parsed)) {
      console.warn(`ActionHandler: Unable to normalize activity id '${activityId}', skipping`);
      return NaN;
    }

    return parsed;
  }
}
