import { Application } from "@microsoft/teams-ai";
import { CardFactory, MessageFactory, ActivityTypes } from "botbuilder";
import { ConversationTracker } from './ConversationTracker';
import { PollingResponse, Activity } from '../types/api';
import { formatActivities } from '../utils/messageFormatter';

/**
 * Interface for send function stored per conversation
 */
interface ConversationSender {
  conversationId: string;
  userId: string;
  send: (message: string | any) => Promise<void>;
  lastUsed: Date;
  lastIds: Set<number>;
}

/**
 * MessageBroadcaster - Handles broadcasting messages to active conversations
 */
export class MessageBroadcaster {
  private app: Application;
  private conversationTracker: ConversationTracker;
  private conversationSenders: Map<string, ConversationSender> = new Map();

  constructor(app: Application, conversationTracker: ConversationTracker) {
    this.app = app;
    this.conversationTracker = conversationTracker;
    console.log('MessageBroadcaster: Initialized');
  }

  /**
   * Register a send function for a conversation
   */
  public registerConversationSender(
    conversationId: string,
    userId: string,
    send: (message: string | any) => Promise<void>
  ): void {
    const key = `${conversationId}/${userId}`;
    const existing = this.conversationSenders.get(key);

    const sender: ConversationSender = {
      conversationId,
      userId,
      send,
      lastUsed: new Date(),
      lastIds: existing?.lastIds ? new Set(existing.lastIds) : new Set<number>()
    };

    this.conversationSenders.set(key, sender);
    console.log(`MessageBroadcaster: Registered sender for ${key}`);
  }

  /**
   * Broadcast polling response to all active conversations
   */
  public async broadcastPollingUpdate(pollingResponse: PollingResponse): Promise<boolean> {
    const activeSenders = Array.from(this.conversationSenders.values());

    if (activeSenders.length === 0) {
      console.log('MessageBroadcaster: No active conversation senders to broadcast to');
      return false;
    }

    console.log(`MessageBroadcaster: Broadcasting to ${activeSenders.length} active conversation senders`);

    const message = this.formatPollingMessage(pollingResponse);
    const broadcastPromises: Promise<boolean>[] = [];
    let hadDuplicateDeliveries = false;

    const responseIds = this.extractIds(pollingResponse.data);

    for (const sender of activeSenders) {
      if (this.haveSameIds(sender.lastIds, responseIds)) {
        console.log(`MessageBroadcaster: Skipping duplicate IDs for ${sender.conversationId}/${sender.userId}`);
        hadDuplicateDeliveries = true;
        continue;
      }
      const promise = this.sendMessageToSender(sender, message, responseIds);
      broadcastPromises.push(promise);
    }

    if (broadcastPromises.length === 0) {
      if (hadDuplicateDeliveries) {
        console.log('MessageBroadcaster: All conversations already have the latest updates');
        return true;
      }

      console.log('MessageBroadcaster: No new updates to broadcast');
      return false;
    }

    try {
      const results = await Promise.allSettled(broadcastPromises);
      const delivered = results.some(result => result.status === 'fulfilled' && result.value === true);

      if (delivered) {
        console.log('MessageBroadcaster: Broadcast completed');
      } else {
        console.warn('MessageBroadcaster: Broadcast attempted but no messages were delivered successfully');
      }

      return delivered;
    } catch (error) {
      console.error('MessageBroadcaster: Error during broadcast:', error);
      return false;
    }
  }

  /**
   * Broadcast error message to all active conversations
   */
  public async broadcastError(pollingResponse: PollingResponse): Promise<void> {
    const activeSenders = Array.from(this.conversationSenders.values());

    if (activeSenders.length === 0) {
      console.log('MessageBroadcaster: No active conversation senders to send error to');
      return;
    }

    console.log(`MessageBroadcaster: Broadcasting error to ${activeSenders.length} active conversation senders`);

    const message = this.formatErrorMessage(pollingResponse);
    const broadcastPromises: Promise<boolean>[] = [];

    for (const sender of activeSenders) {
      const promise = this.sendMessageToSender(sender, message);
      broadcastPromises.push(promise);
    }

    try {
      await Promise.allSettled(broadcastPromises);
      console.log('MessageBroadcaster: Error broadcast completed');
    } catch (error) {
      console.error('MessageBroadcaster: Error during error broadcast:', error);
    }
  }

  /**
   * Send message to a specific sender
   */
  private async sendMessageToSender(
    sender: ConversationSender,
    message: string | any,
    responseIds?: number[]
  ): Promise<boolean> {
    try {
      // Update last used timestamp
      sender.lastUsed = new Date();

      // Send the message using the registered send function
      await sender.send(message);

      console.log(`MessageBroadcaster: Message sent to ${sender.conversationId}/${sender.userId}`);

      if (responseIds) {
        sender.lastIds = new Set(responseIds);
      }

      return true;
    } catch (error) {
      console.error(`MessageBroadcaster: Failed to send message to ${sender.conversationId}/${sender.userId}:`, error);

      // Remove failed sender from the map
      const key = `${sender.conversationId}/${sender.userId}`;
      this.conversationSenders.delete(key);
      console.log(`MessageBroadcaster: Removed failed sender ${key}`);

      return false;
    }
  }

  /**
   * Extract activity IDs from the polling data
   */
  private extractIds(activities: Activity[] = []): number[] {
    return activities.map(activity => activity.id).sort((a, b) => a - b);
  }

  /**
   * Compare stored IDs with newly fetched IDs
   */
  private haveSameIds(previousIds: Set<number>, currentIds: number[]): boolean {
    if (previousIds.size === 0 && currentIds.length === 0) {
      return true;
    }

    if (previousIds.size !== currentIds.length) {
      return false;
    }

    for (const id of currentIds) {
      if (!previousIds.has(id)) {
        return false;
      }
    }

    return true;
  }

  /**
   * Format polling response into a user-friendly message
   */
  private formatPollingMessage(pollingResponse: PollingResponse): string | any {
    if (!pollingResponse.success || !pollingResponse.data) {
      return this.formatErrorMessage(pollingResponse);
    }

    const { data } = pollingResponse;

    console.log(`MessageBroadcaster: Formatting ${data.length} activities for display`);

    // Use table formatting for activity arrays
    return formatActivities(data, true);
  }

  /**
   * Format error message
   */
  private formatErrorMessage(pollingResponse: PollingResponse): string {
    const { error, timestamp } = pollingResponse;
    const timeStr = timestamp.toLocaleTimeString();

    return `⚠️ **Polling Error** (${timeStr})

Unable to fetch data from API: ${error || 'Unknown error'}

_Will retry on next interval_`;
  }

  /**
   * Send a test message to verify broadcasting works
   */
  public async sendTestMessage(): Promise<void> {
    const testResponse: PollingResponse = {
      data: [
        {
          id: 999,
          title: 'Test Activity from Polling Service',
          dueDate: new Date().toISOString(),
          completed: false
        },
        {
          id: 1000,
          title: 'Another Test Activity',
          dueDate: new Date(Date.now() + 86400000).toISOString(), // Tomorrow
          completed: true
        }
      ],
      timestamp: new Date(),
      success: true
    };

    const delivered = await this.broadcastPollingUpdate(testResponse);
    if (!delivered) {
      console.warn('MessageBroadcaster: Test message not delivered to any active conversations');
    }
  }

  /**
   * Get statistics about registered senders
   */
  public getSenderStats(): { totalSenders: number; activeSenders: number } {
    const total = this.conversationSenders.size;
    const now = new Date();
    const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);

    const active = Array.from(this.conversationSenders.values())
      .filter(sender => sender.lastUsed > fiveMinutesAgo).length;

    return { totalSenders: total, activeSenders: active };
  }
}
