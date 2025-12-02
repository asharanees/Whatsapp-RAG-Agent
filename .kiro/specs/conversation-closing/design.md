# Design Document: Conversation Closing

## Overview

This design implements graceful conversation ending by detecting closing signals, sending appropriate thank you messages, and preventing unsolicited bot messages after conversations end.

## Architecture

```
User Message
    ↓
[Closing Signal Detection] ← Check for thanks/bye/goodbye
    ↓
[If Closing Signal]
    ↓
[Generate Closing Message] ← Personalized thank you
    ↓
[Mark Conversation Closed]
    ↓
[Send Closing Message]
    ↓
[Stop Processing] ← No further messages until user initiates
```

## Components and Interfaces

### 1. Closing Signal Detector

**Purpose**: Detect when user is ending the conversation

**Interface**:
```typescript
interface ClosingSignalDetector {
  isClosingSignal(message: string): boolean;
  getClosingType(message: string): 'thanks' | 'goodbye' | 'complete';
}
```

**Closing Patterns**:
- Thanks: "thanks", "thank you", "thx", "appreciate it"
- Goodbye: "bye", "goodbye", "see you", "talk later"
- Complete: "that's all", "that's it", "all set", "done"

### 2. Closing Message Generator

**Purpose**: Generate appropriate closing messages

**Interface**:
```typescript
interface ClosingMessageGenerator {
  generateClosingMessage(
    customerName?: string,
    hadCallback?: boolean,
    hadAppointment?: boolean
  ): string;
}
```

**Message Templates**:
- Basic: "Thank you! Feel free to reach out anytime. 👋"
- With name: "Thank you, [Name]! Feel free to reach out anytime. 👋"
- With callback: "Thank you! We'll call you soon. 👋"
- With appointment: "Thank you! Looking forward to your appointment. 👋"

### 3. Conversation State Extension

**Add to ConversationState**:
```typescript
interface ConversationState {
  // ... existing fields
  conversationStatus: 'active' | 'closing' | 'closed' | 'inactive';
  closedAt?: Date;
  lastUserMessageAt?: Date;
}
```

### 4. Inactivity Checker

**Purpose**: Check if conversation is inactive based on time

**Interface**:
```typescript
interface InactivityChecker {
  isInactive(lastUserMessageAt: Date): boolean;
  getInactivityHours(): number;
}
```

**Configuration**:
- Default inactivity threshold: 24 hours
- Configurable via environment variable: `CONVERSATION_INACTIVITY_HOURS`

## Data Models

### Closing Event
```typescript
interface ClosingEvent {
  userId: string;
  closingType: 'thanks' | 'goodbye' | 'complete' | 'inactivity';
  closedAt: Date;
  hadCallback: boolean;
  hadAppointment: boolean;
  inactivityHours?: number;
}
```

## Implementation Details

### Message Processor Changes

1. **Before routing**, check conversation status:
   - Check if inactive (24+ hours since last user message)
   - If inactive, mark as "inactive" (silent, no message)
   - Check for closing signal
2. **If closing signal detected**:
   - Generate closing message
   - Mark conversation as "closed"
   - Send closing message
   - Return early (don't process further)
3. **If conversation is "closed" or "inactive"** and new message arrives:
   - Mark as "active"
   - Update `lastUserMessageAt`
   - Process normally
4. **After processing any user message**:
   - Update `lastUserMessageAt` to current time

### Closing Signal Patterns

```typescript
const CLOSING_PATTERNS = {
  thanks: /\b(thanks?|thank you|thx|ty|appreciate|grateful)\b/i,
  goodbye: /\b(bye|goodbye|see you|talk later|take care|cheers)\b/i,
  complete: /\b(that'?s? (all|it|everything)|all set|done|perfect)\b/i
};
```

## Error Handling

- If closing message fails to send, log error but still mark conversation as closed
- If state update fails, log error but conversation remains functional
- Closing detection errors should not block normal message processing

## Testing Strategy

### Unit Tests
1. Test closing signal detection with various phrases
2. Test closing message generation with different contexts
3. Test conversation state transitions

### Integration Tests
1. Test full conversation flow with closing
2. Test reopening after closing
3. Test that no messages sent after closing

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system.*

### Property 1: Closing signal detection
*For any* message containing closing keywords, the system should detect it as a closing signal
**Validates: Requirements 1.1**

### Property 2: No messages after closing
*For any* closed conversation, the system should not send messages without user input
**Validates: Requirements 3.1**

### Property 3: Closing message brevity
*For any* closing message, the length should be under 100 characters
**Validates: Requirements 2.3**

### Property 4: Conversation reopening
*For any* closed conversation receiving a new user message, the conversation should transition to active
**Validates: Requirements 3.2**

### Property 5: Inactivity detection
*For any* conversation where last user message was more than 24 hours ago, the conversation should be marked as inactive
**Validates: Requirements 4.1, 4.2**

### Property 6: No messages to inactive conversations
*For any* inactive conversation, the system should not send messages without new user input
**Validates: Requirements 4.3**
