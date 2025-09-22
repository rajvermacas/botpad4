# Polling Mechanism Architecture

## Overview
A lightweight polling service for Teams bot that periodically fetches activities from a REST API and broadcasts updates to all active chat conversations.

## Requirements
- Poll frequency: 10 seconds
- Continuous polling (even on failures)
- Broadcast to all active users
- Deduplication of identical messages
- Display activities in tabular format
- TypeScript implementation

## System Design

### Core Algorithm

```
1. On Bot Initialization:
   - Start polling service with setInterval(10000)
   - Initialize Map<conversationId, conversationReference> for active chats
   - Initialize Set<string> for message deduplication

2. Polling Loop (Every 10 seconds, runs indefinitely):
   - TRY:
     - Fetch GET https://fakerestapi.azurewebsites.net/api/v1/Activities
     - IF HTTP 200 success:
       - Hash the complete response array (MD5/SHA256)
       - IF hash NOT in sentMessageHashes Set:
         - Format activities as Adaptive Card table
         - FOR EACH conversation in activeConversations Map:
           - Send proactive message with formatted table
         - Add hash to sentMessageHashes Set
   - CATCH error:
     - Log error for debugging
     - Continue (next poll in 10 seconds)

3. On Any Incoming User Message:
   - Extract conversation reference from TurnContext
   - Store/update in activeConversations Map
```

## Technical Stack

### Dependencies
- **axios**: HTTP client for REST API calls
- **crypto** (built-in): For response hashing (deduplication)
- **botbuilder**: Bot Framework SDK for proactive messaging (already in project)

### Project Structure
```
src/
├── services/
│   └── pollingService.ts        # Main polling logic and orchestration
├── constants/
│   └── polling.constants.ts     # Hardcoded values (URL, interval, headers)
├── types/
│   └── activity.types.ts        # TypeScript interfaces for API response
└── utils/
    └── messageFormatter.ts      # Adaptive Card table formatting
```

## Data Models

### Activity Interface
```typescript
interface Activity {
  id: number;
  title: string;
  dueDate: string;      // ISO 8601 format
  completed: boolean;
}
```

### State Management
```typescript
// Active conversation tracking
activeConversations: Map<string, Partial<ConversationReference>>

// Deduplication tracking
sentMessageHashes: Set<string>
```

## Implementation Details

### 1. Polling Service Initialization
```typescript
// Called from bot initialization
startPollingService(adapter: BotFrameworkAdapter) {
  setInterval(async () => {
    await pollAndNotify();
  }, POLLING_INTERVAL_MS); // 10000ms
}
```

### 2. API Integration
- **Endpoint**: `https://fakerestapi.azurewebsites.net/api/v1/Activities`
- **Method**: GET
- **Headers**: `accept: application/json; v=1.0`
- **Expected Response**: Array of Activity objects

### 3. Message Deduplication Strategy
- Generate hash of entire API response array using `crypto.createHash('md5')`
- Compare hash with Set of previously sent hashes
- Only send if hash is new (indicates data change)

### 4. Message Format (Adaptive Card)
```
Activities Update
┌────┬──────────────┬─────────────────────┬───────────┐
│ ID │ Title        │ Due Date            │ Completed │
├────┼──────────────┼─────────────────────┼───────────┤
│ 4  │ Activity 4   │ 2025-09-23 02:16    │ ✓         │
│ 5  │ Activity 5   │ 2025-09-23 03:30    │ ✗         │
│ 6  │ Activity 6   │ 2025-09-23 04:45    │ ✓         │
└────┴──────────────┴─────────────────────┴───────────┘
```

### 5. Broadcasting Logic
- Iterate through all stored conversation references
- Use Bot Framework's `continueConversation` method for proactive messaging
- Send identical formatted message to each conversation

## Error Handling

### API Failures
- Log error with timestamp and details
- Continue polling cycle (no interruption)
- No user notification for failures
- No retry logic or exponential backoff

### Message Send Failures
- Log conversation ID and error
- Remove failed conversation from activeConversations Map (optional)
- Continue with remaining conversations

## Constraints & Decisions

### What We're NOT Implementing
- ❌ Exponential backoff
- ❌ Circuit breaker pattern
- ❌ Health metrics/monitoring
- ❌ Configuration via environment variables
- ❌ Persistent storage of sent messages
- ❌ Error notifications to users
- ❌ Retry mechanisms
- ❌ Target channel configuration

### Design Principles
1. **Fail Fast**: Log errors but keep polling
2. **Stateless Restarts**: In-memory storage only
3. **Simple Deduplication**: Hash-based comparison
4. **Broadcast Pattern**: All users get same notification
5. **Minimal Dependencies**: Use existing packages where possible

## Testing Considerations

### Test Environment
- M365 Agent Toolkit Playground
- Multiple concurrent chat sessions
- Simulated API responses

### Test Scenarios
1. Successful polling with data changes
2. API failure handling
3. Duplicate message prevention
4. Multiple user broadcast
5. Bot restart behavior (loses deduplication history)

## Future Enhancements (Out of Scope for POC)
- Selective user notifications
- Configurable polling intervals
- Persistent deduplication storage
- Rich activity filtering
- Custom notification templates
- Rate limiting for large user bases

## Constants Configuration

```typescript
// polling.constants.ts
export const POLLING_CONFIG = {
  API_URL: 'https://fakerestapi.azurewebsites.net/api/v1/Activities',
  INTERVAL_MS: 10000, // 10 seconds
  HEADERS: {
    'accept': 'application/json; v=1.0'
  }
};
```

## Security Considerations
- No authentication required for fake API (POC only)
- No sensitive data in notifications
- Conversation references stored in-memory only
- No PII logging

## Performance Considerations
- Lightweight polling (simple GET request)
- Minimal memory footprint (Set + Map)
- Async/await for non-blocking operations
- No database interactions