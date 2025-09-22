/**
 * API response types for the polling mechanism
 */

export interface TodoItem {
  userId: number;
  id: number;
  title: string;
  completed: boolean;
}

export interface PollingResponse {
  data: TodoItem;
  timestamp: Date;
  success: boolean;
  error?: string;
}

export interface ConversationInfo {
  conversationId: string;
  userId: string;
  lastActivity: Date;
  isActive: boolean;
}