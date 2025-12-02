# Implementation Plan: RAG Loop Prevention

- [x] 1. Update Bedrock RAG prompt template and configuration





  - Modify `src/services/bedrock-rag.ts` to use minimal `{input}` template
  - Remove all references to `$search_results$` placeholder
  - Add `responseStyle: "strict"` to Bedrock configuration
  - Update `getContextualSalesPrompt()` to return minimal template
  - _Requirements: 1.4, 2.1, 2.3, 2.5, 3.1_

- [ ]* 1.1 Write property test for template validation
  - **Property 3: Template excludes search results placeholder**
  - **Property 5: Template is minimal input format**
  - **Property 6: Template length under 50 characters**
  - **Property 7: Strict response mode enabled**
  - **Validates: Requirements 1.4, 2.1, 2.3, 3.1**

- [x] 2. Add conversation context validation





  - Add validation in `enhanceQueryWithContext()` to verify only user messages
  - Throw `ValidationError` if bot messages detected in context
  - Add detailed logging of filtered context for debugging
  - Ensure context is limited to last 3 user messages maximum
  - _Requirements: 1.2, 1.5, 5.1, 5.2, 5.3, 5.5_

- [ ]* 2.1 Write property test for context filtering
  - **Property 2: Context contains only user messages**
  - **Property 4: Context limited to 3 user messages**
  - **Property 9: Error on bot messages in context**
  - **Validates: Requirements 1.2, 1.5, 5.5**

- [x] 3. Create minimal sales personality prompt





  - Add `generateMinimalPrompt()` method to `SalesPersonalityService`
  - Limit minimal prompt to maximum 500 characters
  - Focus on 3-5 core behavioral guidelines only
  - Keep existing full prompt for non-RAG use cases
  - _Requirements: 4.1, 4.2, 4.5_

- [ ]* 3.1 Write property test for minimal personality prompt
  - **Property 8: Minimal personality prompt under 500 characters**
  - **Validates: Requirements 4.1**

- [x] 4. Implement response post-processor service





  - Create new file `src/services/response-post-processor.ts`
  - Implement `process()` method to apply personality after RAG
  - Implement `removeConversionLanguage()` to strip conversion prompts
  - Implement `adjustTone()` for minimal personality adjustments
  - Add configuration interface for post-processing options
  - _Requirements: 2.2, 2.4, 4.3, 4.4_

- [ ]* 4.1 Write unit tests for response post-processor
  - Test conversion language removal
  - Test tone adjustment
  - Test that processing doesn't alter core message content
  - _Requirements: 2.4, 4.3_

- [x] 5. Simplify fallback responses




  - Update `getFallbackResponse()` to return simple, direct responses
  - Remove phrases like "while I'm gathering", "scheduling", "would you like to"
  - Limit fallback responses to maximum 2 sentences
  - Ensure fallback confidence is always 0.3 or lower
  - Set `suggestHumanHandover: true` for all fallbacks
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

- [ ]* 5.1 Write property test for fallback responses
  - **Property 10: Fallback responses exclude conversion prompts**
  - **Property 11: Fallback confidence is low**
  - **Property 12: Fallback responses are brief**
  - **Validates: Requirements 6.1, 6.2, 6.4, 6.5**

- [x] 6. Implement loop detection service





  - Create new file `src/services/loop-detection.ts`
  - Implement `analyzeConversation()` to detect loop patterns
  - Implement `trackResponseLength()` to monitor length trends
  - Implement `detectPatternRepetition()` to find repeated patterns
  - Add in-memory cache for tracking metrics per conversation
  - _Requirements: 7.1, 7.2, 7.3, 7.4_

- [ ]* 6.1 Write property test for loop detection
  - **Property 13: Length increase triggers warning**
  - **Property 14: Loop detection triggers handover**
  - **Validates: Requirements 7.2, 7.4**

- [x] 7. Integrate loop detection into RAG service










  - Call loop detection in `queryKnowledgeBase()` after response generation
  - Add `loopDetection` field to RAGResponse
  - Set `suggestHumanHandover: true` when loops detected
  - Log warnings when loop conditions are met
  - _Requirements: 7.2, 7.3, 7.4_

- [ ]* 7.1 Write integration test for loop detection
  - Simulate multi-turn conversation with length growth
  - Verify loop detection triggers appropriately
  - Verify handover is suggested
  - _Requirements: 7.2, 7.3, 7.4_

- [x] 8. Add loop detection metrics to health monitoring





  - Update `getHealthStatus()` to include loop detection metrics
  - Expose metrics through health monitoring endpoint
  - Add CloudWatch metrics for loop detection events
  - _Requirements: 7.5_

- [ ]* 8.1 Write unit test for health monitoring metrics
  - Verify loop metrics are included in health status
  - Verify metrics format is correct
  - _Requirements: 7.5_

- [x] 9. Update RAG service to use post-processing





  - Integrate `ResponsePostProcessor` into `queryKnowledgeBase()`
  - Apply personality adjustments after RAG generation
  - Remove personality prompt from RAG template
  - Ensure post-processing doesn't alter core message content
  - _Requirements: 2.2, 2.4, 4.3, 4.4_

- [x] 10. Add comprehensive logging and monitoring





  - Log prompt template used for each RAG request
  - Log filtered conversation context (user messages only)
  - Log response style configuration
  - Log loop detection results
  - Add structured logging for debugging loop issues
  - _Requirements: 3.5, 5.1, 5.4_

- [ ]* 10.1 Write integration test for RAG configuration
  - Verify actual Bedrock requests use correct template
  - Verify strict mode is enabled in requests
  - Verify conversation context contains only user messages
  - _Requirements: 1.2, 2.1, 3.1, 5.2, 5.3_
-

- [x] 11. Checkpoint - Ensure all tests pass




  - Ensure all tests pass, ask the user if questions arise.

- [ ]* 12. Create multi-turn conversation integration test
  - Simulate 10-turn conversation with RAG
  - Verify no response length explosion occurs
  - Verify no pattern repetition occurs
  - Verify context filtering works throughout conversation
  - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

- [x] 13. Update configuration and documentation





  - Update environment variables if needed
  - Document new post-processing configuration options
  - Document loop detection thresholds
  - Add migration notes for existing deployments
  - _Requirements: All_

- [x] 14. Final checkpoint - Ensure all tests pass





  - Ensure all tests pass, ask the user if questions arise.
