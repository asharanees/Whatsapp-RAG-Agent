# Requirements Document

## Introduction

This specification addresses the consolidation of lead management functionality into the conversation-state service. Currently, lead profile data is stored within the Conversations DynamoDB table as part of the conversation state, but some legacy references and incomplete migration patterns exist. This refactoring will ensure all lead management operations are properly integrated into the conversation-state service, eliminate any unused database resources, and provide a clean, maintainable architecture.

## Glossary

- **Conversation State Service**: The primary service managing conversation data and state in DynamoDB
- **Lead Profile**: Customer information stored within a conversation state, including name, contact details, interests, and engagement history
- **Conversations Table**: The single DynamoDB table storing all conversation state and lead profile data
- **Lead Management**: Operations for capturing, updating, and tracking customer information and engagement
- **Business Inquiry**: A customer question or request about products/services tracked in the lead profile
- **Conversion Opportunity**: A tracked event indicating potential for customer conversion (e.g., appointment request, callback)

## Requirements

### Requirement 1

**User Story:** As a developer, I want all lead management functionality consolidated in the conversation-state service, so that I have a single source of truth for customer data.

#### Acceptance Criteria

1. WHEN the system needs to update lead information THEN the conversation-state service SHALL provide all necessary methods
2. WHEN lead data is accessed THEN the system SHALL retrieve it from the conversation state in the Conversations table
3. WHEN lead management methods are called THEN the system SHALL operate without external service dependencies

### Requirement 2

**User Story:** As a developer, I want existing lead management code properly integrated, so that all functionality works correctly.

#### Acceptance Criteria

1. WHEN lead capture is triggered THEN the system SHALL extract names from messages and update lead profiles
2. WHEN business inquiries are tracked THEN the system SHALL append them to the lead profile
3. WHEN conversion opportunities are recorded THEN the system SHALL store them in the lead profile
4. WHEN lead status changes THEN the system SHALL update it within the conversation state
