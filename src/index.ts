import { TeamsAdapter } from "@microsoft/teams-ai";
import { TurnContext, MessageFactory } from "botbuilder";
import * as restify from "restify";
import app, { conversationTracker, messageBroadcaster } from "./app/app";

// Create HTTP server
const server = restify.createServer();
server.use(restify.plugins.bodyParser());

// Create adapter for handling bot framework activities
const adapter = new TeamsAdapter({
  appId: process.env.BOT_ID || process.env.MicrosoftAppId || '',
  appPassword: process.env.BOT_PASSWORD || process.env.MicrosoftAppPassword || ''
});

// Listen for incoming requests
server.post("/api/messages", async (req, res) => {
  await adapter.process(req, res as any, async (context: TurnContext) => {
    // Register conversation sender BEFORE processing the message
    // This ensures ALL messages register their sender, not just wildcard matches
    const activity = context.activity;

    // Only process message activities for conversation tracking
    if (activity.type === 'message' && activity.conversation && activity.from) {
      console.log(`Registering conversation sender for ${activity.conversation.id}/${activity.from.id}`);

      // Track the conversation
      conversationTracker.addConversation(activity.conversation.id, activity.from.id);

      // Capture conversation reference for proactive messaging
      const conversationReference = TurnContext.getConversationReference(activity);

      // Create a proactive send function for later broadcasts
      const wrappedSend = async (message: string | any): Promise<void> => {
        const botAppId = process.env.BOT_ID || process.env.MicrosoftAppId || '';

        // Recreate a turn context when broadcasting so we don't rely on the original turn's proxy
        await adapter.continueConversationAsync(botAppId, conversationReference, async (proactiveContext: TurnContext) => {
          if (typeof message === 'string') {
            await proactiveContext.sendActivity(MessageFactory.text(message));
          } else {
            await proactiveContext.sendActivity(message);
          }
        });
      };

      // Register the sender for broadcasting
      messageBroadcaster.registerConversationSender(
        activity.conversation.id,
        activity.from.id,
        wrappedSend
      );

      console.log(`Conversation sender registered successfully for ${activity.conversation.id}/${activity.from.id}`);
    }

    // Now run the application with the context
    await app.run(context);
  });
});

// Start the server
const port = process.env.PORT || process.env.port || 3978;
server.listen(port, () => {
  console.log(`\nAgent started, app listening to ${port}`);
});
