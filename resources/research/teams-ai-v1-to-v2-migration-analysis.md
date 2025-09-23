# Microsoft Teams AI Library: v1.7.4 to v2.0.0 Migration Analysis

**Research Date:** September 23, 2025
**Research Focus:** API differences between @microsoft/teams-ai v1.7.4 and Teams AI Library v2.0.0

## Executive Summary

Microsoft Teams AI Library v2 represents a fundamental reimagining of the Teams development experience. **CRITICAL CLARIFICATION:** The package name changes from `@microsoft/teams-ai` (v1.7.4) to `@microsoft/teams.apps` (v2.0.0), indicating a complete architectural overhaul rather than a simple version bump.

### Key Findings:
- **70-90% reduction in boilerplate code**
- **Unified SDK approach** consolidating BotBuilder, Microsoft Graph, Adaptive Cards, and Client SDKs
- **Complete API surface changes** requiring full migration, not incremental updates
- **Enhanced AI capabilities** with Model Context Protocol (MCP) support
- **Simplified authentication and Graph API integration**

---

## 1. BREAKING CHANGES

### 1.1 Package Name Change
```typescript
// OLD (v1.7.4)
import { Application, TeamsAdapter } from '@microsoft/teams-ai';

// NEW (v2.0.0)
import { App } from '@microsoft/teams.apps';
```

### 1.2 Application Class → App Class
The core `Application` class has been completely replaced:

**v1.7.4 Application Setup:**
```typescript
import {
  ConfigurationServiceClientCredentialFactory,
  MemoryStorage,
  TurnContext,
} from 'botbuilder';
import { Application, TeamsAdapter } from '@microsoft/teams-ai';
import * as restify from 'restify';

// Create adapter
const adapter = new TeamsAdapter(
    {},
    new ConfigurationServiceClientCredentialFactory({
        MicrosoftAppId: process.env.ENTRA_APP_CLIENT_ID,
        MicrosoftAppPassword: process.env.ENTRA_APP_CLIENT_SECRET,
        MicrosoftAppType: 'SingleTenant',
        MicrosoftAppTenantId: process.env.ENTRA_APP_TENANT_ID
    })
);

// Error handling
const onTurnErrorHandler = async (context: TurnContext, error: any) => {
    console.error(`\n [onTurnError] unhandled error: ${error}`);
    await context.sendActivity('The bot encountered an error or bug.');
};

adapter.onTurnError = onTurnErrorHandler;

// Create HTTP server
const server = restify.createServer();
server.use(restify.plugins.bodyParser());

server.listen(process.env.port || process.env.PORT || 3978, () => {
    console.log(`\n${server.name} listening to ${server.url}`);
});

// Define application
const app = new Application<ApplicationTurnState>({
    storage: new MemoryStorage()
});

// Manual server setup
server.post('/api/messages', async (req, res) => {
    await adapter.process(req, res, async (context) => {
        await app.run(context);
    });
});
```

**v2.0.0 App Setup:**
```typescript
import { App } from '@microsoft/teams.apps';
import { LocalStorage } from '@microsoft/teams.common/storage';

// Simplified app initialization
const app = new App({
  clientId: process.env.ENTRA_APP_CLIENT_ID!,
  clientSecret: process.env.ENTRA_APP_CLIENT_SECRET!,
  tenantId: process.env.ENTRA_APP_TENANT_ID!,
});

// Optional storage
const storage = new LocalStorage();

// Simplified error handling
app.event('error', async (client) => {
  console.error('Error event received:', client.error);
  if (client.activity) {
    await app.send(
      client.activity.conversation.id,
      'An error occurred while processing your message.',
    );
  }
});

// Auto-created server
(async () => {
  await app.start(); // Automatically creates server and routes
})();
```

### 1.3 Message Handler Syntax Changes
```typescript
// v1.7.4
app.message("/hi", async (context) => {
  await context.sendActivity("Hi!");
});

app.activity(ActivityTypes.Message, async (context) => {
    await context.sendActivity(`you said: ${context.activity.text}`);
});

// v2.0.0
app.message('/hi', async (client) => {
  await client.send({ type: 'typing' });
  await client.send("Hi!");
});

app.on('message', async (client) => {
  await client.send({ type: 'typing' });
  await client.send(`you said "${client.activity.text}"`);
});
```

### 1.4 TurnContext → Client Object
- `TurnContext` replaced with `client` object
- `context.sendActivity()` → `client.send()`
- `context.activity` → `client.activity`

---

## 2. API DIFFERENCES

### 2.1 Authentication Changes

**v1.7.4 Authentication:**
```typescript
const app = new Application({
    authentication: {
        autoSignIn: (context) => {
            // Complex logic for auto sign-in
            return Promise.resolve(true);
        },
        settings: {
            graph: {
                connectionName: process.env.OAUTH_CONNECTION_NAME!,
                title: "Sign in",
                text: "Please sign in to use the bot.",
                endOnInvalidMessage: true,
                tokenExchangeUri: process.env.TOKEN_EXCHANGE_URI!,
                enableSso: true,
            },
        },
    }
});

app.authentication.get('graph')
    .onUserSignInSuccess(async (context, state) => {
        await context.sendActivity('Successfully logged in');
    });
```

**v2.0.0 Authentication:**
```typescript
const app = new App({
  oauth: {
    defaultConnectionName: 'graph'
  }
});

app.on('message', async (client) => {
  if (!client.isSignedIn) {
    await client.signin({
      oauthCardText: 'Sign in to your account',
      signInButtonText: 'Sign in'
    });
    return;
  }
  // User is authenticated
  const me = await client.userGraph.me.get();
});

app.event('signin', async (client) => {
  const me = await client.userGraph.me.get();
  await client.send(`user "${me.displayName}" signed in.`);
});
```

### 2.2 Graph API Integration

**v1.7.4 (Manual Graph setup required):**
```typescript
// Required separate Graph client setup and token management
import { TeamsInfo } from 'botbuilder';

const members = await TeamsInfo.getMembers(context);
```

**v2.0.0 (Built-in Graph client):**
```typescript
import * as endpoints from '@microsoft/teams.graph-endpoints';

// Direct Graph API access
const me = await app.graph.call(endpoints.me.get);
const user = await app.graph.call(endpoints.users.get, { 'user-id': userId });

// User-specific Graph calls
const me = await client.userGraph.me.get();
```

### 2.3 AI and ActionPlanner Changes

**v1.7.4 ActionPlanner:**
```typescript
const model = new OpenAIModel({
    apiKey: process.env.OPENAI_KEY!,
    defaultModel: 'gpt-4o',
});

const prompts = new PromptManager({
    promptsFolder: path.join(__dirname, '../src/prompts')
});

const planner = new ActionPlanner({
    model,
    prompts,
    defaultPrompt: 'tools'
});

const app = new Application({
    ai: { planner }
});

// Separate actions.json file required
app.ai.action('ToggleLights', async (context, state) => {
    // Action implementation
});
```

**v2.0.0 ChatPrompt:**
```typescript
import { ChatPrompt } from '@microsoft/teams.ai';
import { OpenAIChatModel } from '@microsoft/teams.openai';

const prompt = new ChatPrompt({
  messages: state.messages,
  instructions: 'You are a helpful assistant.',
  model: new OpenAIChatModel({
    model: 'gpt-4o-mini',
    apiKey: process.env.OPENAI_API_KEY,
  }),
})
.function('toggle_lights', 'toggles the lights on/off', () => {
  state.status = !state.status;
})
.function('get_light_status', 'get the current light status', () => {
  return state.status;
});

// No separate actions.json required
```

---

## 3. CONFIGURATION CHANGES

### 3.1 Dependencies

**v1.7.4 package.json:**
```json
{
  "dependencies": {
    "@microsoft/teams-ai": "^1.7.4",
    "botbuilder": "^4.x.x",
    "restify": "^10.x.x"
  }
}
```

**v2.0.0 package.json:**
```json
{
  "dependencies": {
    "@microsoft/teams.apps": "^2.0.0",
    "@microsoft/teams.common": "^2.0.0",
    "@microsoft/teams.graph-endpoints": "^2.0.0",
    "@microsoft/teams.cards": "^2.0.0"
  }
}
```

### 3.2 Server Configuration

**v1.7.4:** Manual server setup with Restify required
**v2.0.0:** Automatic server creation and routing

### 3.3 Environment Variables

**Both versions require similar environment variables:**
```env
ENTRA_APP_CLIENT_ID=your-client-id
ENTRA_APP_CLIENT_SECRET=your-client-secret
ENTRA_APP_TENANT_ID=your-tenant-id
```

---

## 4. MIGRATION PATTERNS

### 4.1 Basic Message Handler Migration

```typescript
// BEFORE (v1.7.4)
app.message("/hello", async (context: TurnContext) => {
    await context.sendActivity("Hello World!");
});

// AFTER (v2.0.0)
app.message('/hello', async (client) => {
    await client.send("Hello World!");
});
```

### 4.2 Adaptive Cards Migration

```typescript
// BEFORE (v1.7.4)
app.message("/card", async (context: TurnContext) => {
    const card = CardFactory.adaptiveCard({
        $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
        version: "1.5",
        type: "AdaptiveCard",
        body: [
            {
                type: "TextBlock",
                text: "Hello, world!",
                wrap: true,
                isSubtle: false,
            }
        ]
    });
    await context.sendActivity({
        attachments: [card],
    });
});

// AFTER (v2.0.0) - Option 1: Direct JSON
app.message("/card", async (client) => {
  await client.send({
    $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
    version: "1.5",
    type: "AdaptiveCard",
    body: [
      {
        type: "TextBlock",
        text: "Hello, world!",
        wrap: true,
        isSubtle: false,
      },
    ]
  });
});

// AFTER (v2.0.0) - Option 2: Typed Cards
import { Card, TextBlock } from "@microsoft/teams.cards";

app.message("/card", async (client) => {
  await client.send(
    new Card(
      new TextBlock("Hello, world!", { wrap: true, isSubtle: false })
    ).withOptions({ width: "Full" })
  );
});
```

### 4.3 Task Modules → Dialogs Migration

```typescript
// BEFORE (v1.7.4)
app.taskModules.fetch("connect-account", async (context, state, data) => {
  return {
    title: "Connect your Microsoft 365 account",
    height: "medium",
    width: "medium",
    url: `https://${process.env.DOMAIN}/connections`,
  };
});

// AFTER (v2.0.0)
app.on("dialog.open", (client) => {
  const dialogType = client.activity.value.data?.opendialogtype;
  if (dialogType === "connect-account") {
    return {
      task: {
        type: "continue",
        value: {
          title: "Connect your Microsoft 365 account",
          height: "medium",
          width: "medium",
          url: `https://${process.env.DOMAIN}/connections`,
        },
      },
    };
  }
});
```

---

## 5. WORKAROUNDS FOR REMOVED FEATURES

### 5.1 ActionPlanner Replacement
- **Removed:** `ActionPlanner` class and `actions.json` files
- **Replacement:** `ChatPrompt` with inline function definitions
- **Migration:** Convert action files to function calls within ChatPrompt

### 5.2 Manual Server Configuration
- **Removed:** Manual Restify server setup
- **Replacement:** Automatic server creation via `app.start()`
- **Workaround:** Use custom `HttpPlugin` for existing server integration

### 5.3 BotBuilder Adapter
- **Removed:** Direct `TeamsAdapter` usage
- **Replacement:** Built-in adapter in `App` class
- **Migration Path:** Use BotBuilder compatibility layer for gradual migration

---

## 6. INSTALLATION AND SETUP

### 6.1 Installation Commands

```bash
# Install Teams AI v2
npm install @microsoft/teams.apps

# Optional: Install CLI for project generation
npm install -g @microsoft/teams.cli

# Create new project
teams new typescript my-agent --template echo
```

### 6.2 Node.js Requirements
- **v1.7.4:** Node.js 16+ recommended
- **v2.0.0:** Node.js 20+ required

### 6.3 TypeScript Requirements
- **v1.7.4:** TypeScript 4.x+
- **v2.0.0:** TypeScript 5.3.0+ (resolution-mode support)

---

## 7. MIGRATION STRATEGY RECOMMENDATIONS

### 7.1 Incremental Migration
1. **Install v2 alongside v1** (different package names allow coexistence)
2. **Use BotBuilder adapter** for gradual feature migration
3. **Migrate message handlers first** (lowest risk)
4. **Update authentication** (medium complexity)
5. **Convert AI features last** (highest complexity)

### 7.2 Complete Rewrite
For new projects or simple bots:
1. **Start with Teams CLI** template generation
2. **Copy business logic** from v1 handlers
3. **Adapt authentication** to new OAuth model
4. **Convert AI prompts** to ChatPrompt format

### 7.3 Testing Strategy
1. **Use DevTools** (http://localhost:3979/devtools) for rapid testing
2. **Maintain parallel environments** during migration
3. **Test authentication flows** thoroughly
4. **Validate Graph API calls** with new endpoints

---

## 8. PERFORMANCE AND BENEFITS

### 8.1 Developer Experience Improvements
- **70-90% less boilerplate code**
- **Unified SDK approach** eliminates multiple package management
- **Built-in TypeScript support** with better type safety
- **Integrated development tools** (CLI, DevTools)

### 8.2 Runtime Improvements
- **Automatic server management**
- **Simplified authentication flows**
- **Native Graph API integration**
- **Enhanced AI capabilities** with MCP support

### 8.3 Maintenance Benefits
- **Single package for all Teams functionality**
- **Consistent API patterns** across features
- **Better error handling** and debugging tools
- **Future-proof architecture** for Teams platform evolution

---

## 9. COMMUNITY INSIGHTS

### 9.1 Adoption Status
- **v2 in developer preview** as of September 2025
- **Active development** with regular updates
- **Migration guides available** for v1 users
- **Community feedback** being actively incorporated

### 9.2 Common Migration Issues
- **Package name confusion** (@microsoft/teams-ai vs @microsoft/teams.apps)
- **Authentication flow changes** requiring OAuth reconfiguration
- **ActionPlanner deprecation** requiring AI prompt refactoring
- **Server setup differences** affecting deployment

---

## 10. FUTURE OUTLOOK

### 10.1 v1 Support Timeline
- **Critical bug fixes** and security patches continue for v1
- **Feature development** focused on v2
- **Migration period** expected to extend through 2025

### 10.2 v2 Roadmap
- **General availability** expected soon
- **Enhanced AI capabilities** with Model Context Protocol
- **Improved Teams integration** across Microsoft 365
- **Developer tools expansion** (CLI, DevTools, debugging)

---

## 11. DETAILED SOURCE REFERENCES

### 11.1 Official Documentation
- [Teams AI Library v2 Documentation](https://microsoft.github.io/teams-ai/)
- [Migration Guide (v1 to v2)](https://microsoft.github.io/teams-ai/typescript/migrations/v1/)
- [Microsoft Teams AI Library GitHub](https://github.com/microsoft/teams-ai)

### 11.2 Microsoft Blog Posts
- [Announcing the updated Teams AI Library and MCP support](https://devblogs.microsoft.com/microsoft365dev/announcing-the-updated-teams-ai-library-and-mcp-support/)

### 11.3 Package Repositories
- [@microsoft/teams-ai v1.7.4](https://www.npmjs.com/package/@microsoft/teams-ai)
- [Microsoft Teams AI Library v2 Reference](https://learn.microsoft.com/en-us/javascript/api/teams-sdk-typescript/?view=msteams-sdk-ts-latest)

### 11.4 Developer Tools
- [Teams CLI Documentation](https://microsoft.github.io/teams-ai/developer-tools/cli)
- [Teams DevTools Documentation](https://microsoft.github.io/teams-ai/developer-tools/devtools)

---

## Conclusion

The migration from @microsoft/teams-ai v1.7.4 to Teams AI Library v2.0.0 represents a significant architectural shift that prioritizes developer experience and modern AI capabilities. While the migration requires substantial code changes due to the complete API redesign, the benefits include dramatically reduced boilerplate code, unified SDK approach, and enhanced AI features.

Organizations should plan for a migration period rather than a simple upgrade, considering the package name change and complete API surface redesign. The coexistence of both versions allows for gradual migration strategies, making the transition manageable for existing applications.

**Recommendation:** For new projects, start with v2. For existing applications, evaluate the complexity of your current implementation and consider incremental migration using the BotBuilder compatibility layer.