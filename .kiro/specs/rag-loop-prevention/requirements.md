# Requirements Document: RAG Loop Prevention

## Introduction

This specification addresses critical infinite loop issues in the AWS Bedrock RAG (Retrieve and Generate) implementation. The current system suffers from recursive self-feeding where the model's previous responses are injected back into subsequent prompts, causing the agent to generate increasingly verbose and repetitive responses. This creates a poor user experience and wastes computational resources.

## Glossary

- **RAG System**: The Retrieve and Generate system that queries the AWS Bedrock Knowledge Base and generates responses
- **Bedrock Agent**: The AWS Bedrock Agent Runtime service that processes RAG requests
- **Prompt Template**: The text template used to structure queries sent to the Bedrock model
- **Search Results Placeholder**: The `$search_results$` variable in prompt templates that Bedrock fills with retrieved knowledge base content
- **Conversation Context**: Historical messages from the conversation used to provide context to the RAG system
- **Sales Personality Prompt**: The large personality configuration text that defines the agent's tone and behavior
- **Response Style**: The Bedrock configuration parameter that controls how strictly the model adheres to retrieved information

## Requirements

### Requirement 1: Eliminate Recursive Self-Feeding

**User Story:** As a system administrator, I want the RAG system to stop feeding its own responses back into subsequent prompts, so that conversations remain coherent and don't spiral into infinite loops.

#### Acceptance Criteria

1. WHEN the RAG system generates a response THEN the system SHALL NOT include that response in the `$search_results$` placeholder for subsequent queries
2. WHEN constructing conversation context THEN the system SHALL filter to include ONLY user messages and exclude all bot-generated responses
3. WHEN Bedrock retrieves knowledge base content THEN the system SHALL ensure retrieved content contains ONLY original knowledge base documents and not previously generated responses
4. WHEN the prompt template is processed THEN the system SHALL NOT contain the `$search_results$` placeholder variable
5. WHEN conversation history is added to queries THEN the system SHALL limit context to the last 3 user messages maximum

### Requirement 2: Simplify Prompt Template

**User Story:** As a developer, I want a minimal prompt template that doesn't override RAG results, so that the knowledge base content is properly utilized without being dominated by personality instructions.

#### Acceptance Criteria

1. WHEN the RAG system constructs a prompt THEN the prompt template SHALL use the simple format `{input}` without additional instructions
2. WHEN the system needs personality configuration THEN the personality prompt SHALL be separated from the RAG prompt template
3. WHEN Bedrock processes a query THEN the prompt template SHALL NOT exceed 50 characters in length
4. WHEN the system generates responses THEN the personality SHALL be applied through post-processing rather than prompt injection
5. THE RAG System SHALL remove all references to `$search_results$` from prompt templates

### Requirement 3: Implement Strict Response Mode

**User Story:** As a system administrator, I want the RAG system to use strict response mode, so that the model stays focused on knowledge base content and reduces hallucination.

#### Acceptance Criteria

1. WHEN configuring the Bedrock RAG request THEN the system SHALL set `responseStyle` to `"strict"`
2. WHEN the model generates responses THEN the system SHALL prioritize knowledge base content over creative generation
3. WHEN insufficient knowledge base content exists THEN the system SHALL acknowledge the limitation rather than hallucinate information
4. WHEN the RAG configuration is initialized THEN the system SHALL validate that strict mode is enabled
5. THE RAG System SHALL log the response style configuration for monitoring purposes

### Requirement 4: Reduce Sales Personality Prompt Size

**User Story:** As a developer, I want a concise sales personality configuration, so that it doesn't dominate RAG responses and cause pattern repetition.

#### Acceptance Criteria

1. WHEN the sales personality prompt is generated THEN the prompt SHALL NOT exceed 500 characters in length
2. WHEN personality traits are defined THEN the system SHALL focus on 3-5 core behavioral guidelines only
3. WHEN the personality prompt is applied THEN the system SHALL use it for response post-processing rather than RAG prompt injection
4. WHEN responses are generated THEN the system SHALL apply personality adjustments after RAG generation completes
5. THE Sales Personality Service SHALL provide a minimal prompt variant specifically for RAG integration

### Requirement 5: Validate Conversation Context Filtering

**User Story:** As a developer, I want to verify that conversation context contains only user messages, so that bot responses never feed back into the model.

#### Acceptance Criteria

1. WHEN conversation context is prepared THEN the system SHALL log the filtered context for verification
2. WHEN context filtering is applied THEN the system SHALL verify that zero bot messages are included
3. WHEN the enhanced query is constructed THEN the system SHALL validate that all context entries have `isUser: true`
4. WHEN debugging loop issues THEN the system SHALL provide detailed logging of what content is being sent to Bedrock
5. THE RAG System SHALL throw an error if bot messages are detected in the conversation context

### Requirement 6: Implement Fallback Response Improvements

**User Story:** As a user, I want fallback responses that don't trigger additional RAG loops, so that error conditions don't cause recursive processing.

#### Acceptance Criteria

1. WHEN RAG queries fail THEN the system SHALL return simple, direct fallback responses without conversion prompts
2. WHEN fallback responses are generated THEN the responses SHALL NOT contain phrases like "while I'm gathering" or "scheduling"
3. WHEN errors occur THEN the system SHALL suggest human handover without triggering additional RAG queries
4. WHEN fallback responses are used THEN the system SHALL set confidence to 0.3 or lower
5. THE RAG System SHALL limit fallback responses to 2 sentences maximum

### Requirement 7: Add Loop Detection Monitoring

**User Story:** As a system administrator, I want monitoring that detects when loops are occurring, so that I can identify and fix issues quickly.

#### Acceptance Criteria

1. WHEN responses are generated THEN the system SHALL track response length trends over the conversation
2. WHEN response length increases by more than 50% between consecutive messages THEN the system SHALL log a warning
3. WHEN the same response pattern appears 3 times consecutively THEN the system SHALL flag a potential loop
4. WHEN loop conditions are detected THEN the system SHALL automatically suggest human handover
5. THE RAG System SHALL expose loop detection metrics through the health monitoring endpoint

### Requirement 8: Test RAG Configuration Changes

**User Story:** As a developer, I want comprehensive tests that verify loop prevention measures, so that I can ensure the fixes work correctly.

#### Acceptance Criteria

1. WHEN testing conversation context THEN the test SHALL verify only user messages are included
2. WHEN testing prompt templates THEN the test SHALL verify `$search_results$` is not present
3. WHEN testing response generation THEN the test SHALL verify responses don't grow exponentially
4. WHEN testing with multiple conversation turns THEN the test SHALL verify no recursive patterns emerge
5. THE Test Suite SHALL include integration tests that simulate multi-turn conversations with RAG
