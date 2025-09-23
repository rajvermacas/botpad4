#!/usr/bin/env ts-node

import { PollingService } from '../lib/services/PollingService';
import { ConversationTracker } from '../lib/services/ConversationTracker';

/**
 * Test script for polling service functionality
 */

console.log('🔄 Starting Polling Service Test...\n');

// Create test instances with new Activities API
const pollingService = new PollingService('https://fakerestapi.azurewebsites.net/api/v1/Activities', 3000);
const conversationTracker = new ConversationTracker();

// Add some test conversations
conversationTracker.addConversation('test-conv-1', 'test-user-1');
conversationTracker.addConversation('test-conv-2', 'test-user-2');

console.log(`📊 Active conversations: ${conversationTracker.getActiveConversationCount()}`);

// Set up event listeners
pollingService.on('data', (pollingResponse) => {
  console.log('✅ Data received:', {
    success: pollingResponse.success,
    timestamp: pollingResponse.timestamp,
    activitiesCount: pollingResponse.data.length,
    firstActivity: pollingResponse.data[0] ? {
      id: pollingResponse.data[0].id,
      title: pollingResponse.data[0].title,
      completed: pollingResponse.data[0].completed
    } : null
  });
});

pollingService.on('dataChanged', (pollingResponse) => {
  console.log('🔄 Data changed detected!');
});

pollingService.on('error', (pollingResponse) => {
  console.error('❌ Polling error:', pollingResponse.error);
});

// Start the polling service
pollingService.start();

console.log('🚀 Polling service started. Press Ctrl+C to stop.\n');

// Handle graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🛑 Shutting down test...');

  await pollingService.shutdown();
  conversationTracker.clear();

  console.log('✅ Test shutdown complete');
  process.exit(0);
});

// Run for 30 seconds then auto-shutdown
setTimeout(async () => {
  console.log('\n⏰ Test timeout reached (30 seconds)');
  await pollingService.shutdown();
  conversationTracker.clear();
  console.log('✅ Test completed successfully');
  process.exit(0);
}, 30000);