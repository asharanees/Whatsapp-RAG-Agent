# Design Document: RAG Loop Prevention

## Overview

This design addresses critical infinite loop issues in the AWS Bedrock RAG implementation by eliminating recursive self-feeding, simplifying prompt templates, implementing strict response mode, and adding comprehensive loop detection. The solution focuses on preventing the model from consuming its own outputs while maintaining the quality and personality of responses through post-processing rather than prompt injection.

## Architecture

### Current Architecture Issues

The current implementation has several architectural flaws that cause loops:

1. **Prompt Template with $search_results$**: The template includes `$search_results$` placeholder which Bedrock fills with retrieved content, but this content can include previously generated responses
2. **Large Personality Prompt in RAG Template**: The 200+ line sales personality prompt is injected into the RAG template, dominating knowledge base content
3. **Potential Bot Message Leakage**: While conversation context filtering exists, there's no validation to ensure bot messages never leak through
4. **Fallback Responses with Conversion Prompts**: Fallback responses contain phrases that can trigger additional RAG queries

### New Architecture

```
User Query
    ↓
[Conversation Context Filter] ← Only user messages, max 3
    ↓
[Simple Query Enhancement] ← Add customer name, topics (no personality)
    ↓
[Bedrock RAG with Minimal Template] ← Template: "{input}" only
    ↓  ↑
    ↓  └─ Knowledge Base (strict mode)
    ↓
[RAG Response]
    ↓
[Loop Detection Check] ← Monitor response patterns
    ↓
[Personality Post-Processing] ← Apply minimal personality adjustments
    ↓
[Final Response]
```

## Components and Interfaces

### 1. BedrockRAGService (Modified)

**File**: `src/services/bedrock-rag.ts`

**Key Changes**:
- Remove `$search_results$` from prompt template
- Use minimal template: `{input}`
- Add strict response mode configuration
- Implement conversation context validation
- Simplify fallback responses
- Add loop detection metrics

**Interface**:
```typescript
interface RAGConfiguration {
  promptTemplate: {
    textPromptTemplate: string; // Changed to "{input}"
  };
  responseStyle: 'strict'; // New parameter
}

interface LoopDetectionMetrics {
  responseLengthTrend: number[];
  patternRepetitionCount: number;
  loopWarningTriggered: boolean;
}
```

### 2. SalesPersonalityService (Modified)

**File**: `src/services/sales-personality.ts`

**Key Changes**:
- Add `generateMinimalPrompt()` method for RAG integration
- Keep full prompt for non-RAG use cases
- Move personality application to post-processing

**New Methods**:
```typescript
static generateMinimalPrompt(businessName: string): string;
static applyPersonalityToResponse(response: string, config: PersonalityConfig): string;
```

### 3. ResponsePostProcessor (New)

**File**: `src/services/response-post-processor.ts`

**Purpose**: Apply personality adjustments after RAG generation

**Interface**:
```typescript
interface PostProcessorConfig {
  removeConversionPrompts: boolean;
  maxLength: number;
  personalityTone: 'professional' | 'friendly' | 'consultative';
}

class ResponsePostProcessor {
  static process(ragResponse: string, config: PostProcessorConfig): string;
  static removeConversionLanguage(text: string): string;
  static adjustTone(text: string, tone: string): string;
}
```

### 4. LoopDetectionService (New)

**File**: `src/services/loop-detection.ts`

**Purpose**: Monitor and detect loop patterns in conversations

**Interface**:
```typescript
interface LoopDetectionResult {
  isLoopDetected: boolean;
  confidence: number;
  reason: string;
  suggestHandover: boolean;
}

class LoopDetectionService {
  static analyzeConversation(messages: ConversationMessage[]): LoopDetectionResult;
  static trackResponseLength(conversationId: string, length: number): void;
  static detectPatternRepetition(responses: string[]): boolean;
}
```

## Data Models

### Enhanced RAG Response

```typescript
interface RAGResponse {
  answer: string;
  confidence: number;
  sources: string[];
  suggestHumanHandover: boolean;
  loopDetection?: LoopDetectionResult; // New field
  processingMetadata?: {
    promptTemplateUsed: string;
    responseStyle: string;
    contextMessagesCount: number;
    personalityApplied: boolean;
  };
}
```

### Loop Detection Metrics

```typescript
interface LoopMetrics {
  conversationId: string;
  responseLengths: number[];
  averageLength: number;
  lengthGrowthRate: number;
  patternRepetitions: number;
  lastChecked: Date;
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Acceptance Criteria Testing Prework

1.1 WHEN the RAG system generates a response THEN the system SHALL NOT include that response in the `$search_results$` placeholder for subsequent queries
Thoughts: This is about ensuring that across all conversations, bot responses never appear in the search results. We can test this by generating random conversations, checking what gets sent to Bedrock, and verifying no bot messages are present.
Testable: yes - property

1.2 WHEN constructing conversation context THEN the system SHALL filter to include ONLY user messages and exclude all bot-generated responses
Thoughts: This is a universal rule about all conversation contexts. We can generate random conversation histories with mixed user/bot messages and verify the filter only returns user messages.
Testable: yes - property

1.3 WHEN Bedrock retrieves knowledge base content THEN the system SHALL ensure retrieved content contains ONLY original knowledge base documents and not previously generated responses
Thoughts: This is about the integrity of the knowledge base itself, which is external to our system. We can't directly test what Bedrock returns, but we can verify we're not polluting the KB.
Testable: no

1.4 WHEN the prompt template is processed THEN the system SHALL NOT contain the `$search_results$` placeholder variable
Thoughts: This is a simple string check that should hold for all prompt templates. We can test that the template string never contains this substring.
Testable: yes - property

1.5 WHEN conversation history is added to queries THEN the system SHALL limit context to the last 3 user messages maximum
Thoughts: This is a rule about all conversation contexts. We can generate conversations of varying lengths and verify the context is always capped at 3 user messages.
Testable: yes - property

2.1 WHEN the RAG system constructs a prompt THEN the prompt template SHALL use the simple format `{input}` without additional instructions
Thoughts: This is checking that the template exactly matches a specific string. This is testable across all configurations.
Testable: yes - property

2.2 WHEN the system needs personality configuration THEN the personality prompt SHALL be separated from the RAG prompt template
Thoughts: This is about code organization, not a functional requirement we can test at runtime.
Testable: no

2.3 WHEN Bedrock processes a query THEN the prompt template SHALL NOT exceed 50 characters in length
Thoughts: This is a simple length check that should hold for all templates. We can verify the template length is always under 50 chars.
Testable: yes - property

2.4 WHEN the system generates responses THEN the personality SHALL be applied through post-processing rather than prompt injection
Thoughts: This is about the implementation approach. We can verify that the RAG call doesn't include personality and that post-processing is applied.
Testable: yes - example

2.5 THE RAG System SHALL remove all references to `$search_results$` from prompt templates
Thoughts: This is the same as 1.4, checking that the string doesn't contain the placeholder.
Testable: yes - property (duplicate of 1.4)

3.1 WHEN configuring the Bedrock RAG request THEN the system SHALL set `responseStyle` to `"strict"`
Thoughts: This is checking a specific configuration value. We can verify this across all RAG requests.
Testable: yes - property

3.2 WHEN the model generates responses THEN the system SHALL prioritize knowledge base content over creative generation
Thoughts: This is about Bedrock's internal behavior which we can't directly control or test. The strict mode setting is our way of requesting this.
Testable: no

3.3 WHEN insufficient knowledge base content exists THEN the system SHALL acknowledge the limitation rather than hallucinate information
Thoughts: This is about Bedrock's behavior with strict mode. We can test that low-confidence responses suggest handover.
Testable: yes - example

3.4 WHEN the RAG configuration is initialized THEN the system SHALL validate that strict mode is enabled
Thoughts: This is a one-time initialization check. We can verify the configuration at startup.
Testable: yes - example

3.5 THE RAG System SHALL log the response style configuration for monitoring purposes
Thoughts: This is about logging behavior. We can verify logs contain the response style.
Testable: yes - example

4.1 WHEN the sales personality prompt is generated THEN the prompt SHALL NOT exceed 500 characters in length
Thoughts: This is a length check that should hold for all minimal prompts. We can test this across different configurations.
Testable: yes - property

4.2 WHEN personality traits are defined THEN the system SHALL focus on 3-5 core behavioral guidelines only
Thoughts: This is a design guideline about content, not a computable property.
Testable: no

4.3 WHEN the personality prompt is applied THEN the system SHALL use it for response post-processing rather than RAG prompt injection
Thoughts: This is the same as 2.4, verifying the implementation approach.
Testable: yes - example (duplicate of 2.4)

4.4 WHEN responses are generated THEN the system SHALL apply personality adjustments after RAG generation completes
Thoughts: This is the same as 2.4 and 4.3, checking the processing order.
Testable: yes - example (duplicate of 2.4)

4.5 THE Sales Personality Service SHALL provide a minimal prompt variant specifically for RAG integration
Thoughts: This is about the API design. We can verify the method exists and returns a short prompt.
Testable: yes - example

5.1 WHEN conversation context is prepared THEN the system SHALL log the filtered context for verification
Thoughts: This is about logging behavior. We can verify logs contain the context.
Testable: yes - example

5.2 WHEN context filtering is applied THEN the system SHALL verify that zero bot messages are included
Thoughts: This is the same as 1.2, verifying only user messages are included.
Testable: yes - property (duplicate of 1.2)

5.3 WHEN the enhanced query is constructed THEN the system SHALL validate that all context entries have `isUser: true`
Thoughts: This is the same as 1.2 and 5.2, checking the filter works correctly.
Testable: yes - property (duplicate of 1.2)

5.4 WHEN debugging loop issues THEN the system SHALL provide detailed logging of what content is being sent to Bedrock
Thoughts: This is about logging behavior for debugging. We can verify comprehensive logs exist.
Testable: yes - example

5.5 THE RAG System SHALL throw an error if bot messages are detected in the conversation context
Thoughts: This is error handling for an invalid state. We can test that bot messages trigger an error.
Testable: yes - property

6.1 WHEN RAG queries fail THEN the system SHALL return simple, direct fallback responses without conversion prompts
Thoughts: This is about the content of fallback responses. We can verify they don't contain conversion language.
Testable: yes - property

6.2 WHEN fallback responses are generated THEN the responses SHALL NOT contain phrases like "while I'm gathering" or "scheduling"
Thoughts: This is checking for specific phrases. We can verify fallback responses never contain these strings.
Testable: yes - property

6.3 WHEN errors occur THEN the system SHALL suggest human handover without triggering additional RAG queries
Thoughts: This is about the error handling flow. We can verify errors set suggestHumanHandover without making new RAG calls.
Testable: yes - example

6.4 WHEN fallback responses are used THEN the system SHALL set confidence to 0.3 or lower
Thoughts: This is a rule about all fallback responses. We can verify confidence is always <= 0.3.
Testable: yes - property

6.5 THE RAG System SHALL limit fallback responses to 2 sentences maximum
Thoughts: This is a length constraint on fallback responses. We can count sentences and verify <= 2.
Testable: yes - property

7.1 WHEN responses are generated THEN the system SHALL track response length trends over the conversation
Thoughts: This is about the tracking mechanism. We can verify lengths are recorded.
Testable: yes - example

7.2 WHEN response length increases by more than 50% between consecutive messages THEN the system SHALL log a warning
Thoughts: This is a rule about all consecutive message pairs. We can test with various length increases.
Testable: yes - property

7.3 WHEN the same response pattern appears 3 times consecutively THEN the system SHALL flag a potential loop
Thoughts: This is a specific pattern detection rule. We can test with repeated patterns.
Testable: yes - example

7.4 WHEN loop conditions are detected THEN the system SHALL automatically suggest human handover
Thoughts: This is about the consequence of loop detection. We can verify the flag is set.
Testable: yes - property

7.5 THE RAG System SHALL expose loop detection metrics through the health monitoring endpoint
Thoughts: This is about the API design. We can verify the endpoint returns metrics.
Testable: yes - example

8.1 WHEN testing conversation context THEN the test SHALL verify only user messages are included
Thoughts: This is a test requirement, not a system requirement.
Testable: no

8.2 WHEN testing prompt templates THEN the test SHALL verify `$search_results$` is not present
Thoughts: This is a test requirement, not a system requirement.
Testable: no

8.3 WHEN testing response generation THEN the test SHALL verify responses don't grow exponentially
Thoughts: This is a test requirement, not a system requirement.
Testable: no

8.4 WHEN testing with multiple conversation turns THEN the test SHALL verify no recursive patterns emerge
Thoughts: This is a test requirement, not a system requirement.
Testable: no

8.5 THE Test Suite SHALL include integration tests that simulate multi-turn conversations with RAG
Thoughts: This is a test requirement, not a system requirement.
Testable: no

### Property Reflection

After reviewing all testable properties, I've identified the following redundancies:

**Redundant Properties**:
- 2.5 is identical to 1.4 (both check for absence of `$search_results$`)
- 5.2 and 5.3 are identical to 1.2 (all verify only user messages in context)
- 4.3 and 4.4 are identical to 2.4 (all verify post-processing approach)

**Consolidation Plan**:
- Keep 1.4 (remove 2.5) - checking template doesn't contain `$search_results$`
- Keep 1.2 (remove 5.2, 5.3) - verifying only user messages in context
- Keep 2.4 (remove 4.3, 4.4) - verifying post-processing approach

**Properties to Keep**:
- 1.1, 1.2, 1.4, 1.5 - Core loop prevention
- 2.1, 2.3, 2.4 - Template simplification
- 3.1 - Strict mode configuration
- 4.1 - Minimal personality prompt
- 5.5 - Error on bot messages in context
- 6.1, 6.2, 6.4, 6.5 - Fallback improvements
- 7.2, 7.4 - Loop detection

This reduces from 35 acceptance criteria to 15 unique, testable properties.

### Property 1: Bot responses never in search results
*For any* RAG query, the content sent to Bedrock should never contain text from previous bot-generated responses
**Validates: Requirements 1.1**

### Property 2: Context contains only user messages
*For any* conversation history, when filtered for RAG context, the result should contain only messages where `isUser: true`
**Validates: Requirements 1.2**

### Property 3: Template excludes search results placeholder
*For any* RAG configuration, the prompt template string should not contain the substring `$search_results$`
**Validates: Requirements 1.4**

### Property 4: Context limited to 3 user messages
*For any* conversation with more than 3 user messages, the RAG context should contain exactly the last 3 user messages
**Validates: Requirements 1.5**

### Property 5: Template is minimal input format
*For any* RAG configuration, the prompt template should exactly match `{input}` or be a simple variant without personality instructions
**Validates: Requirements 2.1**

### Property 6: Template length under 50 characters
*For any* RAG prompt template, the character length should be less than or equal to 50
**Validates: Requirements 2.3**

### Property 7: Strict response mode enabled
*For any* RAG request configuration, the `responseStyle` parameter should be set to `"strict"`
**Validates: Requirements 3.1**

### Property 8: Minimal personality prompt under 500 characters
*For any* minimal personality prompt generated for RAG, the character length should be less than or equal to 500
**Validates: Requirements 4.1**

### Property 9: Error on bot messages in context
*For any* conversation context that contains bot messages, the system should throw a validation error before sending to Bedrock
**Validates: Requirements 5.5**

### Property 10: Fallback responses exclude conversion prompts
*For any* fallback response, the text should not contain conversion-triggering phrases like "schedule", "book", "while I'm gathering", or "would you like to"
**Validates: Requirements 6.1, 6.2**

### Property 11: Fallback confidence is low
*For any* fallback response, the confidence score should be less than or equal to 0.3
**Validates: Requirements 6.4**

### Property 12: Fallback responses are brief
*For any* fallback response, the text should contain at most 2 sentences
**Validates: Requirements 6.5**

### Property 13: Length increase triggers warning
*For any* pair of consecutive responses in a conversation, if the second response is more than 50% longer than the first, a warning should be logged
**Validates: Requirements 7.2**

### Property 14: Loop detection triggers handover
*For any* conversation where loop conditions are detected (pattern repetition or length growth), the `suggestHumanHandover` flag should be set to true
**Validates: Requirements 7.4**

## Error Handling

### Error Scenarios

1. **Bot Messages in Context**: Throw `ValidationError` with details about which messages are bot-generated
2. **Invalid Template Configuration**: Throw `ConfigurationError` if template contains prohibited content
3. **Bedrock API Failures**: Return fallback response with low confidence and handover suggestion
4. **Loop Detection Threshold Exceeded**: Log critical warning and force human handover
5. **Missing Required Configuration**: Throw `ConfigurationError` at initialization

### Error Response Format

```typescript
interface ErrorResponse {
  error: string;
  code: 'VALIDATION_ERROR' | 'CONFIGURATION_ERROR' | 'BEDROCK_ERROR' | 'LOOP_DETECTED';
  details: Record<string, any>;
  fallbackResponse?: RAGResponse;
}
```

## Testing Strategy

### Unit Tests

1. **Conversation Context Filtering**
   - Test that mixed user/bot messages are filtered to only user messages
   - Test that empty conversations return empty context
   - Test that context is limited to last 3 user messages

2. **Template Validation**
   - Test that template doesn't contain `$search_results$`
   - Test that template length is under 50 characters
   - Test that template matches expected format

3. **Fallback Response Generation**
   - Test that fallback responses are under 2 sentences
   - Test that fallback responses don't contain conversion prompts
   - Test that fallback confidence is <= 0.3

4. **Minimal Personality Prompt**
   - Test that minimal prompt is under 500 characters
   - Test that minimal prompt contains core personality only

### Property-Based Tests

The following property-based tests will use a PBT library (fast-check for TypeScript) with a minimum of 100 iterations per test.

1. **Property Test: Context Filtering**
   - **Feature: rag-loop-prevention, Property 2: Context contains only user messages**
   - Generate random conversation histories with mixed user/bot messages
   - Verify filtered context contains only user messages

2. **Property Test: Context Length Limiting**
   - **Feature: rag-loop-prevention, Property 4: Context limited to 3 user messages**
   - Generate conversations with varying numbers of user messages (0-20)
   - Verify context never exceeds 3 user messages

3. **Property Test: Template Validation**
   - **Feature: rag-loop-prevention, Property 3: Template excludes search results placeholder**
   - Generate various configuration scenarios
   - Verify template never contains `$search_results$`

4. **Property Test: Fallback Response Quality**
   - **Feature: rag-loop-prevention, Property 10: Fallback responses exclude conversion prompts**
   - Generate random error scenarios
   - Verify fallback responses don't contain prohibited phrases

5. **Property Test: Loop Detection**
   - **Feature: rag-loop-prevention, Property 13: Length increase triggers warning**
   - Generate conversations with varying response length patterns
   - Verify warnings are triggered for 50%+ length increases

### Integration Tests

1. **Multi-Turn Conversation Test**
   - Simulate 10-turn conversation with RAG
   - Verify no response length explosion
   - Verify no pattern repetition
   - Verify context filtering works throughout

2. **Bedrock RAG Configuration Test**
   - Verify actual Bedrock requests use correct template
   - Verify strict mode is enabled
   - Verify conversation context contains only user messages

3. **Loop Detection Integration Test**
   - Simulate loop-prone scenarios
   - Verify loop detection triggers
   - Verify human handover is suggested

### Test Configuration

- **PBT Library**: fast-check (TypeScript)
- **Minimum Iterations**: 100 per property test
- **Test Framework**: Jest
- **Coverage Target**: 90% for modified files

## Implementation Notes

### Migration Strategy

1. **Phase 1**: Update prompt template to `{input}` and enable strict mode
2. **Phase 2**: Add conversation context validation and error handling
3. **Phase 3**: Implement minimal personality prompt and post-processing
4. **Phase 4**: Add loop detection monitoring
5. **Phase 5**: Update fallback responses

### Backward Compatibility

- Existing RAG queries will continue to work
- Response format remains unchanged
- New `loopDetection` field is optional in RAGResponse

### Performance Considerations

- Post-processing adds minimal latency (<10ms)
- Loop detection tracking uses in-memory cache with TTL
- Validation checks are O(n) where n is conversation length (typically <20 messages)

### Monitoring and Observability

- Log all RAG requests with template used
- Track loop detection metrics in CloudWatch
- Alert on loop detection threshold breaches
- Monitor response length trends per conversation
