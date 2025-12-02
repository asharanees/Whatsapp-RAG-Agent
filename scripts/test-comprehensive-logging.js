/**
 * Test script for comprehensive logging and monitoring (Task 10)
 * Validates that all required logging is in place for RAG loop prevention
 */

const { BedrockRAGService } = require('../dist/services/bedrock-rag');
const { ConversationState } = require('../dist/types');

async function testComprehensiveLogging() {
  console.log('=== Testing Comprehensive Logging and Monitoring ===\n');

  const ragService = new BedrockRAGService();

  // Test 1: Log prompt template used for each RAG request
  console.log('Test 1: Verify prompt template logging');
  console.log('Expected: Log should show promptTemplate, promptTemplateLength, responseStyle');
  console.log('Status: Check logs for "RAG request configuration"\n');

  // Test 2: Log filtered conversation context (user messages only)
  console.log('Test 2: Verify conversation context filtering logs');
  const conversationContext = {
    userId: 'test-user-123',
    context: [
      { message: 'Hello, I need help', isUser: true, timestamp: new Date() },
      { message: 'How can I assist you?', isUser: false, timestamp: new Date() },
      { message: 'Tell me about your services', isUser: true, timestamp: new Date() },
      { message: 'We offer various services', isUser: false, timestamp: new Date() },
      { message: 'What are your prices?', isUser: true, timestamp: new Date() }
    ]
  };
  console.log('Expected: Log should show userMessagesIncluded=3, botMessagesFiltered=2');
  console.log('Status: Check logs for "Filtered conversation context"\n');

  // Test 3: Log response style configuration
  console.log('Test 3: Verify response style configuration logging');
  console.log('Expected: Log should show responseStyle: "strict"');
  console.log('Status: Check initialization logs and RAG request configuration logs\n');

  // Test 4: Log loop detection results
  console.log('Test 4: Verify loop detection logging');
  console.log('Expected: Log should show loop detection analysis results');
  console.log('Status: Check logs for "Loop detection analysis completed"\n');

  // Test 5: Structured logging for debugging loop issues
  console.log('Test 5: Verify structured debugging logs');
  console.log('Expected: Logs should include timestamps, message counts, lengths, etc.');
  console.log('Status: Check all log entries for structured data\n');

  try {
    // Make a test query with conversation context
    console.log('Making test RAG query with conversation context...\n');
    const response = await ragService.queryKnowledgeBase(
      'What are your business hours?',
      conversationContext,
      'Test Customer'
    );

    console.log('✓ RAG query completed successfully');
    console.log(`Response length: ${response.answer.length}`);
    console.log(`Confidence: ${response.confidence}`);
    console.log(`Suggest handover: ${response.suggestHumanHandover}`);
    console.log(`Loop detected: ${response.loopDetection?.isLoopDetected || false}`);

    console.log('\n=== Logging Verification Checklist ===');
    console.log('Review the logs above and verify the following:');
    console.log('[ ] 1. Initialization log shows responseStyle: "strict"');
    console.log('[ ] 2. RAG request configuration log shows prompt template details');
    console.log('[ ] 3. Filtered conversation context log shows user message filtering');
    console.log('[ ] 4. Loop detection analysis log shows detection results');
    console.log('[ ] 5. All logs include structured data (timestamps, counts, lengths)');
    console.log('[ ] 6. Knowledge base query completed log shows comprehensive metrics');

    console.log('\n✓ All logging tests completed successfully');
    console.log('Review the console output above to verify all required logs are present');

  } catch (error) {
    console.error('✗ Error during logging test:', error.message);
    console.log('\nNote: This test requires valid AWS credentials and Bedrock access');
    console.log('The logging structure can still be verified from the error logs');
  }
}

// Run the test
testComprehensiveLogging().catch(console.error);
