# Design Document

## Overview

This design consolidates lead management functionality into the conversation-state service. The lead profile data is already stored within the Conversations DynamoDB table as part of each conversation state object. The existing conversation-state service has been extended with lead management methods that were previously in a separate service. This design ensures all methods are properly integrated, tested, and documented.

## Architecture

### Single Table Design

The system uses a single DynamoDB table (Conversations) that stores:
- Conversation state (messages, status, timestamps)
- Lead profile (customer info, interests, engagement history)
- Conversation metadata (mode, activity tracking)

This eliminates the need for separate tables and JOIN operations, simplifying the architecture.

### Service Structure

```
ConversationStateService
├── Core Conversation Methods
│   ├── getConversationState()
│   ├── createConversationState()
│   ├── updateConversationState()
│   └── deleteConversationState()
├── Lead Profile Methods
│   ├── initializeLeadProfile()
│   ├── updateLeadProfile()
│   ├── getLeadByPhoneNumber()
│   └── getLeadStats()
├── Lead Capture Methods
│   ├── handleLeadCapture()
│   ├── extractNameFromMessage()
│   ├── isValidName()
│   └── formatName()
└── Lead Tracking Methods
    ├── addBusinessInquiry()
    ├── trackConversionOpportunity()
    └── updateLeadStatus()
```

## Components and Interfaces

### ConversationStateService

The service provides all lead management operations through methods that operate on the conversation state stored in DynamoDB.

**Key Methods:**

1. **handleLeadCapture(message, isNewUser)** - Main entry point for lead capture flow
   - Creates conversation state for new users
   - Extracts names from messages
   - Updates lead profile with captured information
   - Returns appropriate response messages

2. **addBusinessInquiry(userId, inquiry)** - Tracks customer questions
   - Appends inquiry to leadProfile.businessInquiries array
   - Timestamps each inquiry
   - Limits inquiry text to 200 characters

3. **trackConversionOpportunity(userId, opportunity)** - Records conversion events
   - Appends to leadProfile.conversionOpportunities array
   - Timestamps each opportunity
   - Tracks opportunity type and details

4. **updateLeadStatus(userId, status, reason)** - Updates lead engagement level
   - Sets leadProfile.leadStatus
   - Logs status change with reason
   - Updates lastActivity timestamp

5. **getLeadStats()** - Provides lead analytics
   - Scans all conversations with lead profiles
   - Counts leads by status (new, qualified, converted)
   - Returns aggregate statistics

## Data Models

### CustomerProfile (within ConversationState)

```typescript
interface CustomerProfile {
  id: string;
  phoneNumber: string;
  name?: string;
  firstContactDate: Date;
  conversationSummary: string;
  topics: string[];
  interests: string[];
  leadStatus: 'new' | 'engaged' | 'qualified' | 'converted';
  businessInquiries: Array<{
    inquiry: string;
    timestamp: string;
  }>;
  appointmentLinksShared: number;
  callBackRequests: any[];
  conversionOpportunities: Array<{
    type: string;
    timestamp: string;
    [key: string]: any;
  }>;
}
```

### ConversationState (DynamoDB Item)

```typescript
interface ConversationState {
  userId: string; // Primary key (phone number)
  currentMode: 'bot' | 'human';
  context: ConversationMessage[];
  lastActivity: Date;
  conversationStatus: 'active' | 'closing' | 'closed' | 'inactive';
  lastUserMessageAt?: Date;
  closedAt?: Date;
  leadProfile?: CustomerProfile; // Embedded lead data
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Lead data round-trip consistency
*For any* lead profile data stored in the conversation state, retrieving the lead data should return the same information that was stored
**Validates: Requirements 1.2**

### Property 2: Name extraction handles varied message formats
*For any* message containing a valid name pattern (e.g., "My name is John", "I'm Sarah", "Call me Mike"), the extraction should return a properly formatted name, and for any message without a valid name pattern, it should return null
**Validates: Requirements 2.1**

### Property 3: Business inquiries preserve order and timestamps
*For any* sequence of business inquiries added to a lead profile, each inquiry should appear in the array in insertion order with a valid timestamp
**Validates: Requirements 2.2**

### Property 4: Conversion opportunities are stored correctly
*For any* conversion opportunity recorded, it should be appended to the opportunities array with a timestamp and all provided fields preserved
**Validates: Requirements 2.3**

### Property 5: Lead status updates preserve other profile data
*For any* lead profile with existing data, when updating the lead status, all other profile fields (name, inquiries, opportunities, etc.) should remain unchanged
**Validates: Requirements 2.4**

## Error Handling

All lead management methods follow consistent error handling:

1. **Graceful Degradation** - Methods return sensible defaults on errors rather than throwing
2. **Comprehensive Logging** - All errors logged with context (userId, operation, error message)
3. **Null Safety** - Methods check for null/undefined states before operations
4. **Validation** - Input validation (name format, inquiry length) before database operations

Error scenarios:
- Missing conversation state → Create new state automatically
- Missing lead profile → Initialize profile automatically
- DynamoDB errors → Log error, return false/null, allow retry
- Invalid input → Validate and reject with appropriate response

## Testing Strategy

### Unit Tests

Focus on specific method behaviors:
- Name extraction with various message formats
- Name validation logic (valid/invalid names)
- Lead profile initialization with correct defaults
- Error handling when DynamoDB operations fail

### Property-Based Tests

Using a property-based testing library (fast-check for TypeScript), verify:
- Property 1: Lead initialization completeness
- Property 2: Update preservation of existing data
- Property 3: Inquiry ordering and timestamps
- Property 4: Name extraction rejection of invalid inputs
- Property 5: Statistics aggregation correctness

Each property test should run a minimum of 100 iterations with randomly generated inputs.

### Integration Tests

Test the complete flow:
- New user → lead capture → name extraction → profile update
- Existing user → business inquiry → opportunity tracking → status update
- Multiple users → lead statistics calculation

## Implementation Notes

### Completed Work

The conversation-state service already includes:
- All lead management methods (lines 936-1026)
- Lead capture with name extraction
- Business inquiry tracking
- Conversion opportunity tracking
- Lead statistics aggregation

### Remaining Work

1. **Complete truncated methods** - The file appears truncated; ensure all helper methods are complete
2. **Add comprehensive tests** - Property-based tests for the 5 correctness properties
3. **Update imports** - Ensure any code importing from old lead-management service uses conversation-state
4. **Documentation** - Add JSDoc comments to all lead management methods
5. **Validation** - Verify no references to unused Leads table exist

### Migration Path

Since the methods are already in conversation-state service:
1. Search codebase for any imports of old lead-management service
2. Update imports to use conversation-state service methods
3. Remove any unused lead-management service files
4. Verify serverless.yml has no Leads table definition
5. Test all lead management flows end-to-end
