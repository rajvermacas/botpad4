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
   * Process an action (approve/reject) for an activity
   */
  public async processAction(action: string, activityId: number): Promise<void> {
    console.log(`ActionHandler: Processing ${action} for activity ID ${activityId}`);

    // Check if already processed
    if (this.processedActivities.has(activityId)) {
      console.log(`ActionHandler: Activity ${activityId} already processed`);
      return;
    }

    // Mark as processed
    this.processedActivities.add(activityId);

    // Log the action
    const logEntry = { activityId, action, timestamp: new Date() };
    this.actionLog.push(logEntry);

    console.log(`ActionHandler: ${action === 'approve' ? 'Approved' : 'Rejected'} activity ${activityId}`);

    // Emit event for listeners
    this.emit('activityProcessed', {
      activityId,
      action,
      timestamp: new Date()
    });
  }

  /**
   * Process bulk actions (bulk_approve/bulk_reject) for multiple activities
   */
  public async processBulkAction(action: string, activityIds: number[]): Promise<void> {
    console.log(`ActionHandler: Processing bulk ${action} for ${activityIds.length} activities: [${activityIds.join(', ')}]`);

    // Extract the base action (remove 'bulk_' prefix)
    const baseAction = action.replace('bulk_', '');
    let processedCount = 0;
    let skippedCount = 0;

    for (const activityId of activityIds) {
      // Check if already processed
      if (this.processedActivities.has(activityId)) {
        console.log(`ActionHandler: Activity ${activityId} already processed (skipping)`);
        skippedCount++;
        continue;
      }

      // Mark as processed
      this.processedActivities.add(activityId);

      // Log the action
      const logEntry = { activityId, action: baseAction, timestamp: new Date() };
      this.actionLog.push(logEntry);

      processedCount++;
    }

    console.log(`ActionHandler: Bulk ${baseAction} completed - ${processedCount} processed, ${skippedCount} skipped`);

    // Emit bulk event for listeners
    this.emit('bulkActivityProcessed', {
      activityIds,
      action: baseAction,
      processedCount,
      skippedCount,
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
}