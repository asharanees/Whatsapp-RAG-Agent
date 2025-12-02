# Requirements Document: Conversation Closing

## Introduction

The system should gracefully end conversations when users signal completion or after periods of inactivity, preventing unsolicited bot messages and improving user experience.

## Glossary

- **Closing Signal**: User message indicating conversation end (e.g., "thanks", "bye", "goodbye")
- **Conversation State**: The current status of a conversation (active, closing, closed)
- **Closing Message**: Polite thank you message sent when conversation ends

## Requirements

### Requirement 1: Detect Conversation Closing Signals

**User Story:** As a user, I want the bot to recognize when I'm ending the conversation, so that it doesn't continue sending messages unnecessarily.

#### Acceptance Criteria

1. WHEN a user sends a closing message (thanks, bye, goodbye, that's all) THEN the system SHALL detect it as a closing signal
2. WHEN a closing signal is detected THEN the system SHALL mark the conversation state as "closing"
3. WHEN the conversation is in "closing" state THEN the system SHALL send a polite closing message
4. WHEN a closing message is sent THEN the system SHALL mark the conversation as "closed"
5. WHEN a conversation is "closed" THEN the system SHALL NOT send any unsolicited messages until the user initiates a new conversation

### Requirement 2: Send Appropriate Closing Messages

**User Story:** As a user, I want to receive a polite thank you message when I end the conversation, so that I feel the interaction was complete and professional.

#### Acceptance Criteria

1. WHEN sending a closing message THEN the system SHALL include a thank you
2. WHEN the user has a name THEN the closing message SHALL personalize with their name
3. WHEN sending a closing message THEN the system SHALL be brief (under 100 characters)
4. WHEN a callback or appointment was scheduled THEN the closing message SHALL acknowledge it
5. THE closing message SHALL NOT include conversion prompts or questions

### Requirement 3: Prevent Unsolicited Messages After Closing

**User Story:** As a user, I want the bot to stop messaging me after I say goodbye, so that I'm not bothered with unnecessary messages.

#### Acceptance Criteria

1. WHEN a conversation is "closed" THEN the system SHALL NOT send any messages without user input
2. WHEN a user sends a new message after closing THEN the system SHALL reopen the conversation
3. WHEN reopening a conversation THEN the system SHALL greet the user appropriately
4. WHEN a conversation is closed THEN the system SHALL log the closing event
5. THE system SHALL maintain conversation history even after closing

### Requirement 4: Auto-Close Inactive Conversations

**User Story:** As a user, I want conversations to automatically close after a period of inactivity, so that I don't receive unexpected messages later.

#### Acceptance Criteria

1. WHEN a conversation has no user activity for 24 hours THEN the system SHALL mark it as "inactive"
2. WHEN checking conversation status THEN the system SHALL calculate time since last user message
3. WHEN a conversation is "inactive" THEN the system SHALL NOT send unsolicited messages
4. WHEN an inactive conversation receives a new user message THEN the system SHALL reactivate it
5. THE system SHALL NOT send closing messages for inactivity (silent close only)
