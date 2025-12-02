# Implementation Plan: Conversation Closing

- [x] 1. Add conversation status to ConversationState type





  - Add `conversationStatus: 'active' | 'closing' | 'closed' | 'inactive'` field
  - Add `closedAt?: Date` field
  - Add `lastUserMessageAt?: Date` field
  - Update type definitions in `src/types/index.ts`
  - _Requirements: 1.2, 1.4, 4.1_

- [x] 2. Create closing signal detector





  - Create `src/services/conversation-closing.ts`
  - Implement `isClosingSignal()` method with regex patterns
  - Implement `getClosingType()` method
  - Add patterns for thanks, goodbye, and complete signals
  - _Requirements: 1.1, 1.2_

- [x] 3. Create closing message generator





  - Add `generateClosingMessage()` method to conversation-closing service
  - Implement personalization with customer name
  - Implement context-aware messages (callback, appointment)
  - Ensure messages are under 100 characters
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_

- [x] 4. Add inactivity detection





  - Add `isInactive()` method to check if conversation inactive (24+ hours)
  - Add `CONVERSATION_INACTIVITY_HOURS` environment variable (default: 24)
  - Implement time calculation from `lastUserMessageAt`
  - _Requirements: 4.1, 4.2_

- [x] 5. Integrate closing detection into message processor





  - Check for inactivity at start of `processMessage()`
  - If inactive, mark as "inactive" (no message sent)
  - Check for closing signal
  - If closing signal detected, generate and send closing message
  - Mark conversation as "closed" in state
  - Return early without further processing
  - Update `lastUserMessageAt` after processing user message
  - _Requirements: 1.2, 1.3, 1.4, 1.5, 4.1, 4.3_

- [x] 6. Implement conversation reopening logic





  - Check if conversation is "closed" or "inactive" at start of `processMessage()`
  - If closed/inactive and new message arrives, mark as "active"
  - Update `lastUserMessageAt` to current time
  - Log reopening event
  - Continue with normal processing
  - _Requirements: 3.2, 3.3, 3.5, 4.4_

- [x] 7. Add logging for closing events





  - Log when closing signal detected
  - Log when closing message sent
  - Log when conversation marked as closed
  - Log when conversation marked as inactive
  - Log when conversation reopened
  - _Requirements: 3.4_

- [x] 8. Update conversation state service





  - Add methods to update conversation status
  - Ensure status persists to DynamoDB
  - Add method to check if conversation is closed/inactive
  - Update `lastUserMessageAt` when user messages arrive
  - _Requirements: 1.4, 3.5, 4.1_

- [x] 9. Add environment configuration





  - Add `CONVERSATION_INACTIVITY_HOURS` to `.env.example`
  - Document default value (24 hours)
  - Add to config service
  - _Requirements: 4.1_

- [x] 10. Test conversation closing flow





  - Test with various closing phrases
  - Test personalization with/without name
  - Test with callback/appointment context
  - Test reopening after closing
  - Test inactivity detection (mock time)
  - Test reopening after inactivity
  - Verify no unsolicited messages after closing/inactivity
  - _Requirements: All_
