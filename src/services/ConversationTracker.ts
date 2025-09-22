import { ConversationInfo } from '../types/api';

/**
 * ConversationTracker - Manages active conversations for broadcasting
 */
export class ConversationTracker {
  private activeConversations: Map<string, ConversationInfo> = new Map();
  private readonly inactivityTimeoutMs: number;

  constructor(inactivityTimeoutMs: number = 300000) { // 5 minutes default
    this.inactivityTimeoutMs = inactivityTimeoutMs;
    console.log(`ConversationTracker initialized with inactivity timeout: ${this.inactivityTimeoutMs}ms`);

    // Start cleanup interval
    setInterval(() => {
      this.cleanupInactiveConversations();
    }, 60000); // Check every minute
  }

  /**
   * Add or update a conversation
   */
  public addConversation(conversationId: string, userId: string): void {
    const key = this.getConversationKey(conversationId, userId);
    const conversationInfo: ConversationInfo = {
      conversationId,
      userId,
      lastActivity: new Date(),
      isActive: true
    };

    this.activeConversations.set(key, conversationInfo);
    console.log(`ConversationTracker: Added/Updated conversation ${key}`);
  }

  /**
   * Remove a conversation
   */
  public removeConversation(conversationId: string, userId: string): void {
    const key = this.getConversationKey(conversationId, userId);
    const removed = this.activeConversations.delete(key);

    if (removed) {
      console.log(`ConversationTracker: Removed conversation ${key}`);
    }
  }

  /**
   * Update last activity for a conversation
   */
  public updateActivity(conversationId: string, userId: string): void {
    const key = this.getConversationKey(conversationId, userId);
    const conversation = this.activeConversations.get(key);

    if (conversation) {
      conversation.lastActivity = new Date();
      console.log(`ConversationTracker: Updated activity for ${key}`);
    }
  }

  /**
   * Get all active conversations
   */
  public getActiveConversations(): ConversationInfo[] {
    return Array.from(this.activeConversations.values())
      .filter(conv => conv.isActive);
  }

  /**
   * Get conversation count
   */
  public getActiveConversationCount(): number {
    return this.getActiveConversations().length;
  }

  /**
   * Check if a conversation is active
   */
  public isConversationActive(conversationId: string, userId: string): boolean {
    const key = this.getConversationKey(conversationId, userId);
    const conversation = this.activeConversations.get(key);
    return conversation ? conversation.isActive : false;
  }

  /**
   * Mark a conversation as inactive
   */
  public markInactive(conversationId: string, userId: string): void {
    const key = this.getConversationKey(conversationId, userId);
    const conversation = this.activeConversations.get(key);

    if (conversation) {
      conversation.isActive = false;
      console.log(`ConversationTracker: Marked conversation ${key} as inactive`);
    }
  }

  /**
   * Get conversation statistics
   */
  public getStats(): {
    total: number;
    active: number;
    inactive: number;
  } {
    const total = this.activeConversations.size;
    const active = this.getActiveConversations().length;
    const inactive = total - active;

    return { total, active, inactive };
  }

  /**
   * Generate unique conversation key
   */
  private getConversationKey(conversationId: string, userId: string): string {
    return `${conversationId}/${userId}`;
  }

  /**
   * Clean up inactive conversations based on timeout
   */
  private cleanupInactiveConversations(): void {
    const now = new Date();
    const conversationsToRemove: string[] = [];

    for (const [key, conversation] of this.activeConversations) {
      const timeSinceLastActivity = now.getTime() - conversation.lastActivity.getTime();

      if (timeSinceLastActivity > this.inactivityTimeoutMs) {
        conversationsToRemove.push(key);
      }
    }

    // Remove inactive conversations
    conversationsToRemove.forEach(key => {
      this.activeConversations.delete(key);
      console.log(`ConversationTracker: Cleaned up inactive conversation ${key}`);
    });

    if (conversationsToRemove.length > 0) {
      console.log(`ConversationTracker: Cleaned up ${conversationsToRemove.length} inactive conversations`);
    }
  }

  /**
   * Clear all conversations
   */
  public clear(): void {
    this.activeConversations.clear();
    console.log('ConversationTracker: Cleared all conversations');
  }
}