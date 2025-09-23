import { App } from "@microsoft/teams.apps";
import { ChatPrompt } from "@microsoft/teams.ai";
import { LocalStorage } from "@microsoft/teams.common";
import { OpenAIChatModel } from "@microsoft/teams.openai";
import { MessageActivity, TokenCredentials } from '@microsoft/teams.api';
import { ManagedIdentityCredential } from '@azure/identity';
import * as fs from 'fs';
import * as path from 'path';
import config from "../config";
import { PollingService } from "../services/PollingService";
import { ConversationTracker } from "../services/ConversationTracker";
import { MessageBroadcaster } from "../services/MessageBroadcaster";
import { HealthCheckService } from "../services/HealthCheckService";

// Create storage for conversation history
const storage = new LocalStorage();

// Load instructions from file on initialization
function loadInstructions(): string {
  const instructionsFilePath = path.join(__dirname, "instructions.txt");
  return fs.readFileSync(instructionsFilePath, 'utf-8').trim();
}

// Load instructions once at startup
const instructions = loadInstructions();

const createTokenFactory = () => {
  return async (scope: string | string[], tenantId?: string): Promise<string> => {
    const managedIdentityCredential = new ManagedIdentityCredential({
        clientId: process.env.CLIENT_ID
      });
    const scopes = Array.isArray(scope) ? scope : [scope];
    const tokenResponse = await managedIdentityCredential.getToken(scopes, {
      tenantId: tenantId
    });
   
    return tokenResponse.token;
  };
};

// Configure authentication using TokenCredentials
const tokenCredentials: TokenCredentials = {
  clientId: process.env.CLIENT_ID || '',
  token: createTokenFactory()
};

const credentialOptions = config.MicrosoftAppType === "UserAssignedMsi" ? { ...tokenCredentials } : undefined;

// Create the app with storage
const app = new App({
  ...credentialOptions,
  storage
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

pollingService.on('dataChanged', (pollingResponse) => {
  console.log('Data change detected:', JSON.stringify(pollingResponse));
  messageBroadcaster.broadcastPollingUpdate(pollingResponse);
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

// Handle incoming messages
app.on('message', async ({ send, stream, activity }) => {
  // Check if this is an adaptive card action
  if (activity.value) {
    console.log('Activity with value received:', JSON.stringify(activity.value));
    const data: any = activity.value;

    // Check if this is a bulk approve/reject action
    if (data.action && data.activityIds && Array.isArray(data.activityIds)) {
      console.log(`Processing bulk ${data.action} action for ${data.activityIds.length} activities: [${data.activityIds.join(', ')}]`);

      try {
        // Process the bulk action through the ActionHandler
        await pollingService.actionHandler.processBulkAction(data.action, data.activityIds);

        // Trigger immediate poll to refresh data
        pollingService.triggerImmediatePoll();

        // Send confirmation message
        const baseAction = data.action.replace('bulk_', '');
        const actionVerb = baseAction === 'approve' ? 'approved' : 'rejected';
        const emoji = baseAction === 'approve' ? '✅' : '❌';
        await send(`${emoji} Bulk action completed: ${data.activityIds.length} activities ${actionVerb}`);

        console.log(`Bulk action processed: ${data.activityIds.length} activities were ${actionVerb}`);
      } catch (error) {
        console.error('Bulk action failed:', error);
        await send('❌ Bulk action failed. Please try again.');
      }
      return;
    }

    // Check if this is a single approve/reject action
    if (data.action && data.activityId) {
      console.log(`Processing ${data.action} action for activity ${data.activityId}`);

      try {
        // Process the action through the ActionHandler
        await pollingService.actionHandler.processAction(data.action, data.activityId);

        // Trigger immediate poll to refresh data
        pollingService.triggerImmediatePoll();

        // Send confirmation message
        const actionVerb = data.action === 'approve' ? 'approved' : 'rejected';
        const emoji = data.action === 'approve' ? '✅' : '❌';
        await send(`${emoji} Activity #${data.activityId} has been ${actionVerb}`);

        console.log(`Action processed: Activity ${data.activityId} was ${actionVerb}`);
      } catch (error) {
        console.error('Single action failed:', error);
        await send(`❌ Failed to ${data.action} activity #${data.activityId}. Please try again.`);
      }
      return;
    }
  }

  // Track conversation for polling updates
  conversationTracker.addConversation(activity.conversation.id, activity.from.id);

  // Register the send function for broadcasting (wrapped to match the expected signature)
  const wrappedSend = async (message: string | MessageActivity): Promise<void> => {
    await send(message);
  };
  messageBroadcaster.registerConversationSender(activity.conversation.id, activity.from.id, wrappedSend);

  const text = activity.text?.toLowerCase();

  // Check for special polling commands first
  if (text === '/health' || text === '/status') {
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

    await send(message);
    return;
  }

  if (text === '/polling start') {
    pollingService.start();
    await send('✅ Polling service started');
    return;
  }

  if (text === '/polling stop') {
    pollingService.stop();
    await send('🛑 Polling service stopped');
    return;
  }

  if (text === '/polling test') {
    await messageBroadcaster.sendTestMessage();
    await send('🧪 Test message sent to all active conversations');
    return;
  }

  // Regular message handling
  //Get conversation history
  const conversationKey = `${activity.conversation.id}/${activity.from.id}`;
  const messages = storage.get(conversationKey) || [];

  try {
    const prompt = new ChatPrompt({
      messages,
      instructions,
      model: new OpenAIChatModel({
        model: config.openAIModelName,
        apiKey: config.openAIKey
      })
    })

    if (activity.conversation.isGroup) {
      // If the conversation is a group chat, we need to send the final response
      // back to the group chat
      const response = await prompt.send(activity.text);
      const responseActivity = new MessageActivity(response.content).addAiGenerated().addFeedback();
      await send(responseActivity);
    } else {
        await prompt.send(activity.text, {
          onChunk: (chunk) => {
            stream.emit(chunk);
          },
        });
      // We wrap the final response with an AI Generated indicator
      stream.emit(new MessageActivity().addAiGenerated().addFeedback());
    }
    storage.set(conversationKey, messages);
  } catch (error) {
    console.error(error);
    await send("The agent encountered an error or bug.");
    await send("To continue to run this agent, please fix the agent source code.");
  }
});

app.on('message.submit.feedback', async ({ activity }) => {
  //add custom feedback process logic here
  console.log("Your feedback is " + JSON.stringify(activity.value));
})

// Handle action submit events (approve/reject buttons)
app.on('message.submit', async ({ activity, send }) => {
  console.log('Message submit received:', JSON.stringify(activity.value));
  const data: any = activity.value;

  // Check if this is a bulk approve/reject action
  if (data && data.action && data.activityIds && Array.isArray(data.activityIds)) {
    console.log(`Processing bulk ${data.action} action for ${data.activityIds.length} activities: [${data.activityIds.join(', ')}]`);

    try {
      // Process the bulk action through the ActionHandler
      await pollingService.actionHandler.processBulkAction(data.action, data.activityIds);

      // Trigger immediate poll to refresh data
      pollingService.triggerImmediatePoll();

      // Send confirmation message
      const baseAction = data.action.replace('bulk_', '');
      const actionVerb = baseAction === 'approve' ? 'approved' : 'rejected';
      const emoji = baseAction === 'approve' ? '✅' : '❌';
      await send(`${emoji} Bulk action completed: ${data.activityIds.length} activities ${actionVerb}`);

      // Log action details
      console.log(`Bulk action processed: ${data.activityIds.length} activities were ${actionVerb}`);
    } catch (error) {
      console.error('Bulk action failed:', error);
      await send('❌ Bulk action failed. Please try again.');
    }
    return;
  }

  // Check if this is a single approve/reject action
  if (data && data.action && data.activityId) {
    console.log(`Processing ${data.action} action for activity ${data.activityId}`);

    try {
      // Process the action through the ActionHandler
      await pollingService.actionHandler.processAction(data.action, data.activityId);

      // Trigger immediate poll to refresh data
      pollingService.triggerImmediatePoll();

      // Send confirmation message
      const actionVerb = data.action === 'approve' ? 'approved' : 'rejected';
      const emoji = data.action === 'approve' ? '✅' : '❌';
      await send(`${emoji} Activity #${data.activityId} has been ${actionVerb}`);

      // Log action details
      console.log(`Action processed: Activity ${data.activityId} was ${actionVerb}`);
    } catch (error) {
      console.error('Single action failed:', error);
      await send(`❌ Failed to ${data.action} activity #${data.activityId}. Please try again.`);
    }
    return;
  }

  console.log('Message submit received but not an approve/reject action:', data);
})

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
