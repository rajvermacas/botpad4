import { App } from "@microsoft/teams.apps";
import { MessageActivity } from '@microsoft/teams.api';
import { ConversationTracker } from './ConversationTracker';
import { PollingResponse } from '../types/api';

/**
 * MessageBroadcaster - Handles broadcasting messages to active conversations
 */
export class MessageBroadcaster {
  private app: App;
  private conversationTracker: ConversationTracker;

  constructor(app: App, conversationTracker: ConversationTracker) {
    this.app = app;
    this.conversationTracker = conversationTracker;
    console.log('MessageBroadcaster: Initialized');
  }

  /**
   * Broadcast polling response to all active conversations
   */
  public async broadcastPollingUpdate(pollingResponse: PollingResponse): Promise<void> {
    const activeConversations = this.conversationTracker.getActiveConversations();

    if (activeConversations.length === 0) {
      console.log('MessageBroadcaster: No active conversations to broadcast to');
      return;
    }

    console.log(`MessageBroadcaster: Broadcasting to ${activeConversations.length} active conversations`);

    const message = this.formatPollingMessage(pollingResponse);
    const broadcastPromises: Promise<void>[] = [];

    for (const conversation of activeConversations) {
      const promise = this.sendMessageToConversation(conversation.conversationId, message);
      broadcastPromises.push(promise);
    }

    try {
      await Promise.allSettled(broadcastPromises);
      console.log('MessageBroadcaster: Broadcast completed');
    } catch (error) {
      console.error('MessageBroadcaster: Error during broadcast:', error);
    }
  }

  /**
   * Broadcast error message to all active conversations
   */
  public async broadcastError(pollingResponse: PollingResponse): Promise<void> {
    const activeConversations = this.conversationTracker.getActiveConversations();

    if (activeConversations.length === 0) {
      console.log('MessageBroadcaster: No active conversations to send error to');
      return;
    }

    console.log(`MessageBroadcaster: Broadcasting error to ${activeConversations.length} active conversations`);

    const message = this.formatErrorMessage(pollingResponse);
    const broadcastPromises: Promise<void>[] = [];

    for (const conversation of activeConversations) {
      const promise = this.sendMessageToConversation(conversation.conversationId, message);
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
   * Send message to a specific conversation
   */
  private async sendMessageToConversation(conversationId: string, message: string): Promise<void> {
    try {
      // Create a message activity with AI generated indicator
      const messageActivity = new MessageActivity(message).addAiGenerated();

      // For now, we'll log the broadcast message instead of actually sending
      // This will require integration with the Teams adapter in a more complex way
      console.log(`MessageBroadcaster: Would send to conversation ${conversationId}: ${message.substring(0, 100)}...`);

      // TODO: Implement actual message sending through proper Teams channel
      // This requires proper conversation reference and context handling

      console.log(`MessageBroadcaster: Message logged for conversation ${conversationId}`);
    } catch (error) {
      console.error(`MessageBroadcaster: Failed to send message to conversation ${conversationId}:`, error);

      // Mark conversation as inactive if sending fails
      // Note: We need to extract userId from somewhere or handle differently
      // For now, we'll just log the error
    }
  }

  /**
   * Format polling response into a user-friendly message
   */
  private formatPollingMessage(pollingResponse: PollingResponse): string {
    if (!pollingResponse.success || !pollingResponse.data) {
      return this.formatErrorMessage(pollingResponse);
    }

    const { data, timestamp } = pollingResponse;
    const timeStr = timestamp.toLocaleTimeString();

    return `🔔 **API Update** (${timeStr})

**Todo Item:**
- **ID:** ${data.id}
- **Title:** ${data.title}
- **User ID:** ${data.userId}
- **Status:** ${data.completed ? '✅ Completed' : '⏳ Pending'}

_Auto-generated from polling service_`;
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
      data: {
        id: 999,
        title: 'Test Message from Polling Service',
        userId: 1,
        completed: false
      },
      timestamp: new Date(),
      success: true
    };

    await this.broadcastPollingUpdate(testResponse);
  }
}