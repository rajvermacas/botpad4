import { ConversationTracker } from '../src/services/ConversationTracker';

describe('ConversationTracker', () => {
  let conversationTracker: ConversationTracker;

  beforeEach(() => {
    conversationTracker = new ConversationTracker(60000); // 1 minute timeout for testing
  });

  afterEach(() => {
    conversationTracker.clear();
  });

  describe('Add and Remove Conversations', () => {
    test('should add a conversation', () => {
      const conversationId = 'test-conversation-1';
      const userId = 'test-user-1';

      conversationTracker.addConversation(conversationId, userId);

      expect(conversationTracker.isConversationActive(conversationId, userId)).toBe(true);
      expect(conversationTracker.getActiveConversationCount()).toBe(1);
    });

    test('should remove a conversation', () => {
      const conversationId = 'test-conversation-1';
      const userId = 'test-user-1';

      conversationTracker.addConversation(conversationId, userId);
      conversationTracker.removeConversation(conversationId, userId);

      expect(conversationTracker.isConversationActive(conversationId, userId)).toBe(false);
      expect(conversationTracker.getActiveConversationCount()).toBe(0);
    });

    test('should update conversation activity', () => {
      const conversationId = 'test-conversation-1';
      const userId = 'test-user-1';

      conversationTracker.addConversation(conversationId, userId);

      // Wait a moment
      setTimeout(() => {
        conversationTracker.updateActivity(conversationId, userId);
        expect(conversationTracker.isConversationActive(conversationId, userId)).toBe(true);
      }, 100);
    });
  });

  describe('Active Conversations Management', () => {
    test('should return active conversations', () => {
      conversationTracker.addConversation('conv1', 'user1');
      conversationTracker.addConversation('conv2', 'user2');

      const activeConversations = conversationTracker.getActiveConversations();

      expect(activeConversations).toHaveLength(2);
      expect(activeConversations[0].conversationId).toBe('conv1');
      expect(activeConversations[1].conversationId).toBe('conv2');
    });

    test('should mark conversation as inactive', () => {
      conversationTracker.addConversation('conv1', 'user1');
      conversationTracker.markInactive('conv1', 'user1');

      expect(conversationTracker.isConversationActive('conv1', 'user1')).toBe(false);
      expect(conversationTracker.getActiveConversationCount()).toBe(0);
    });

    test('should return correct statistics', () => {
      conversationTracker.addConversation('conv1', 'user1');
      conversationTracker.addConversation('conv2', 'user2');
      conversationTracker.markInactive('conv2', 'user2');

      const stats = conversationTracker.getStats();

      expect(stats.total).toBe(2);
      expect(stats.active).toBe(1);
      expect(stats.inactive).toBe(1);
    });
  });

  describe('Conversation Keys', () => {
    test('should handle different conversation-user combinations', () => {
      conversationTracker.addConversation('conv1', 'user1');
      conversationTracker.addConversation('conv1', 'user2'); // Same conversation, different user
      conversationTracker.addConversation('conv2', 'user1'); // Different conversation, same user

      expect(conversationTracker.getActiveConversationCount()).toBe(3);
    });
  });

  describe('Clear Conversations', () => {
    test('should clear all conversations', () => {
      conversationTracker.addConversation('conv1', 'user1');
      conversationTracker.addConversation('conv2', 'user2');

      conversationTracker.clear();

      expect(conversationTracker.getActiveConversationCount()).toBe(0);
      expect(conversationTracker.getStats().total).toBe(0);
    });
  });
});