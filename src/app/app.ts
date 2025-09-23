import { Application, ActionPlanner, OpenAIModel, PromptManager } from "@microsoft/teams-ai";
import { TurnContext, MemoryStorage, CardFactory, MessageFactory, ActivityTypes } from "botbuilder";
import { ManagedIdentityCredential } from '@azure/identity';
import * as fs from 'fs';
import * as path from 'path';
import config from "../config";
import { PollingService } from "../services/PollingService";
import { ConversationTracker } from "../services/ConversationTracker";
import { MessageBroadcaster } from "../services/MessageBroadcaster";
import { HealthCheckService } from "../services/HealthCheckService";

// Create storage for conversation history
const storage = new MemoryStorage();

// Load instructions from file on initialization
function loadInstructions(): string {
  const instructionsFilePath = path.join(__dirname, "instructions.txt");
  return fs.readFileSync(instructionsFilePath, 'utf-8').trim();
}

// Load instructions once at startup
const instructions = loadInstructions();

// Create OpenAI Model for v1.7.4
const model = new OpenAIModel({
  apiKey: config.openAIKey,
  defaultModel: config.openAIModelName,
  useSystemMessages: true,
  logRequests: true
});

// Create the ActionPlanner
const planner = new ActionPlanner({
  model,
  prompts: new PromptManager({
    promptsFolder: path.join(__dirname, '../prompts')
  }),
  defaultPrompt: 'chat'
});

// Create the application with v1.7.4 Application class
const app = new Application({
  storage,
  ai: {
    planner
  }
});

// Initialize polling services
const conversationTracker = new ConversationTracker();
const messageBroadcaster = new MessageBroadcaster(app, conversationTracker);
const pollingService = new PollingService(config.polling.apiUrl, config.polling.intervalMs);
const healthCheckService = new HealthCheckService(pollingService, conversationTracker);

// Set up polling event handlers
pollingService.on('data', (pollingResponse) => {
  console.log('Received polling data:', JSON.stringify(pollingResponse));
});

pollingService.on('dataChanged', async (pollingResponse, confirmDelivery?: (wasDelivered?: boolean) => void) => {
  console.log('Data change detected:', JSON.stringify(pollingResponse));

  try {
    const delivered = await messageBroadcaster.broadcastPollingUpdate(pollingResponse);
    confirmDelivery?.(delivered);
  } catch (error) {
    console.error('Polling data broadcast failed:', error);
    confirmDelivery?.(false);
  }
});

pollingService.on('error', (pollingResponse) => {
  console.error('Polling error:', pollingResponse.error);
  messageBroadcaster.broadcastError(pollingResponse);
});

// Start polling service if enabled
if (config.polling.enabled) {
  console.log('Starting polling service...');
  pollingService.start();
} else {
  console.log('Polling service is disabled');
}

// Handle incoming messages - v1.7.4 style
app.message('/health', async (context: TurnContext, state: any) => {
  const health = healthCheckService.getHealthStatus();
  const senderStats = messageBroadcaster.getSenderStats();
  const message = `**System Health Status: ${health.status.toUpperCase()}**

**Polling Service:**
- Running: ${health.services.polling.isRunning ? '✅' : '❌'}
- Retry Count: ${health.services.polling.retryCount}
- Last Response: ${health.services.polling.lastResponse ? '✅' : '❌'}

**Conversations:**
- Total: ${health.services.conversations.total}
- Active: ${health.services.conversations.active}
- Inactive: ${health.services.conversations.inactive}

**Message Broadcasting:**
- Registered Senders: ${senderStats.totalSenders}
- Active Senders: ${senderStats.activeSenders}

**System:**
- Uptime: ${Math.floor(health.uptime)} seconds
- Timestamp: ${health.timestamp}`;

  await context.sendActivity(MessageFactory.text(message));
});

app.message('/status', async (context: TurnContext, state: any) => {
  // Same as /health
  const health = healthCheckService.getHealthStatus();
  const senderStats = messageBroadcaster.getSenderStats();
  const message = `**System Health Status: ${health.status.toUpperCase()}**

**Polling Service:**
- Running: ${health.services.polling.isRunning ? '✅' : '❌'}
- Retry Count: ${health.services.polling.retryCount}
- Last Response: ${health.services.polling.lastResponse ? '✅' : '❌'}

**Conversations:**
- Total: ${health.services.conversations.total}
- Active: ${health.services.conversations.active}
- Inactive: ${health.services.conversations.inactive}

**Message Broadcasting:**
- Registered Senders: ${senderStats.totalSenders}
- Active Senders: ${senderStats.activeSenders}

**System:**
- Uptime: ${Math.floor(health.uptime)} seconds
- Timestamp: ${health.timestamp}`;

  await context.sendActivity(MessageFactory.text(message));
});

app.message('/polling start', async (context: TurnContext, state: any) => {
  pollingService.start();
  await context.sendActivity(MessageFactory.text('✅ Polling service started'));
});

app.message('/polling stop', async (context: TurnContext, state: any) => {
  pollingService.stop();
  await context.sendActivity(MessageFactory.text('🛑 Polling service stopped'));
});

app.message('/polling test', async (context: TurnContext, state: any) => {
  await messageBroadcaster.sendTestMessage();
  await context.sendActivity(MessageFactory.text('🧪 Test message sent to all active conversations'));
});

// Handle adaptive card actions
app.adaptiveCards.actionSubmit('approve', async (context: TurnContext, state: any, data: any) => {
  if (data.activityId) {
    console.log(`Processing approve action for activity ${data.activityId}`);

    try {
      // Process the action through the ActionHandler
      await pollingService.actionHandler.processAction('approve', data.activityId);

      // Trigger immediate poll to refresh data
      pollingService.triggerImmediatePoll();

      // Send confirmation message
      await context.sendActivity(MessageFactory.text(`✅ Activity #${data.activityId} has been approved`));

      console.log(`Action processed: Activity ${data.activityId} was approved`);
    } catch (error) {
      console.error('Single action failed:', error);
      await context.sendActivity(MessageFactory.text(`❌ Failed to approve activity #${data.activityId}. Please try again.`));
    }
  }
});

app.adaptiveCards.actionSubmit('reject', async (context: TurnContext, state: any, data: any) => {
  if (data.activityId) {
    console.log(`Processing reject action for activity ${data.activityId}`);

    try {
      // Process the action through the ActionHandler
      await pollingService.actionHandler.processAction('reject', data.activityId);

      // Trigger immediate poll to refresh data
      pollingService.triggerImmediatePoll();

      // Send confirmation message
      await context.sendActivity(MessageFactory.text(`❌ Activity #${data.activityId} has been rejected`));

      console.log(`Action processed: Activity ${data.activityId} was rejected`);
    } catch (error) {
      console.error('Single action failed:', error);
      await context.sendActivity(MessageFactory.text(`❌ Failed to reject activity #${data.activityId}. Please try again.`));
    }
  }
});

app.adaptiveCards.actionSubmit('bulk_approve', async (context: TurnContext, state: any, data: any) => {
  if (data.activityIds && Array.isArray(data.activityIds)) {
    console.log(`Processing bulk approve action for ${data.activityIds.length} activities: [${data.activityIds.join(', ')}]`);

    try {
      // Process the bulk action through the ActionHandler
      await pollingService.actionHandler.processBulkAction('bulk_approve', data.activityIds);

      // Trigger immediate poll to refresh data
      pollingService.triggerImmediatePoll();

      // Send confirmation message
      await context.sendActivity(MessageFactory.text(`✅ Bulk action completed: ${data.activityIds.length} activities approved`));

      console.log(`Bulk action processed: ${data.activityIds.length} activities were approved`);
    } catch (error) {
      console.error('Bulk action failed:', error);
      await context.sendActivity(MessageFactory.text('❌ Bulk action failed. Please try again.'));
    }
  }
});

app.adaptiveCards.actionSubmit('bulk_reject', async (context: TurnContext, state: any, data: any) => {
  if (data.activityIds && Array.isArray(data.activityIds)) {
    console.log(`Processing bulk reject action for ${data.activityIds.length} activities: [${data.activityIds.join(', ')}]`);

    try {
      // Process the bulk action through the ActionHandler
      await pollingService.actionHandler.processBulkAction('bulk_reject', data.activityIds);

      // Trigger immediate poll to refresh data
      pollingService.triggerImmediatePoll();

      // Send confirmation message
      await context.sendActivity(MessageFactory.text(`❌ Bulk action completed: ${data.activityIds.length} activities rejected`));

      console.log(`Bulk action processed: ${data.activityIds.length} activities were rejected`);
    } catch (error) {
      console.error('Bulk action failed:', error);
      await context.sendActivity(MessageFactory.text('❌ Bulk action failed. Please try again.'));
    }
  }
});

// Handle regular messages with AI
app.message('*', async (context: TurnContext, state: any) => {
  // Conversation tracking and sender registration now happens in index.ts
  // at the adapter level to ensure ALL messages are registered, not just wildcard matches

  // Let the AI planner handle the response
  await app.ai.run(context, state);
});

// Add feedback handler
app.ai.action('feedback', async (context: TurnContext, state: any, parameters: any) => {
  console.log("Your feedback is " + JSON.stringify(parameters));
  await context.sendActivity(MessageFactory.text("Thank you for your feedback!"));
  return "action_complete";
});

// Graceful shutdown handling
process.on('SIGINT', async () => {
  console.log('Received SIGINT, shutting down gracefully...');
  await pollingService.shutdown();
  conversationTracker.clear();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('Received SIGTERM, shutting down gracefully...');
  await pollingService.shutdown();
  conversationTracker.clear();
  process.exit(0);
});

// Export services for external access
export { pollingService, conversationTracker, messageBroadcaster, healthCheckService };
export default app;
