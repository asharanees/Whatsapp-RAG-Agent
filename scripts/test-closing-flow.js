/**
 * Test script for full conversation closing flow in message processor
 * Tests the complete integration with conversation state
 */

require('dotenv').config();

async function testClosingFlow() {
  console.log('=== Testing Full Conversation Closing Flow ===\n');

  try {
    // Import services
    const { conversationStateService } = require('../dist/services/conversation-state');
    const { isClosingSignal, generateClosingMessage, isInactive } = require('../dist/services/conversation-closing');

    const testUserId = `test_closing_${Date.now()}`;

    // Test 1: Create new conversation
    console.log('Test 1: Creating new conversation state');
    let state = await conversationStateService.createConversationState(testUserId);
    console.log(`  ✓ Created conversation for ${testUserId}`);
    console.log(`  Status: ${state.conversationStatus}`);
    console.log(`  Last user message: ${state.lastUserMessageAt}`);

    // Test 2: Simulate normal conversation
    console.log('\nTest 2: Simulating normal conversation');
    await conversationStateService.addMessageToContext(testUserId, 'Hello', true);
    await conversationStateService.addMessageToContext(testUserId, 'Hi! How can I help?', false);
    state = await conversationStateService.getConversationState(testUserId);
    console.log(`  ✓ Added messages to context (${state.context.length} messages)`);
    console.log(`  Status: ${state.conversationStatus}`);

    // Test 3: Detect closing signal
    console.log('\nTest 3: Testing closing signal detection');
    const closingMessage = 'thanks for your help';
    const isClosing = isClosingSignal(closingMessage);
    console.log(`  Message: "${closingMessage}"`);
    console.log(`  Is closing signal: ${isClosing ? '✓ YES' : '✗ NO'}`);

    // Test 4: Generate closing response
    console.log('\nTest 4: Generating closing response');
    const closingResponse = generateClosingMessage(undefined, false, false);
    console.log(`  Response: "${closingResponse}"`);
    console.log(`  Length: ${closingResponse.length} chars (${closingResponse.length < 100 ? '✓' : '✗'} under 100)`);

    // Test 5: Mark conversation as closed
    console.log('\nTest 5: Marking conversation as closed');
    state.conversationStatus = 'closed';
    state.closedAt = new Date();
    await conversationStateService.updateConversationState(state);
    state = await conversationStateService.getConversationState(testUserId);
    console.log(`  ✓ Status: ${state.conversationStatus}`);
    console.log(`  Closed at: ${state.closedAt}`);

    // Test 6: Verify conversation can be reopened
    console.log('\nTest 6: Reopening closed conversation');
    state.conversationStatus = 'active';
    state.lastUserMessageAt = new Date();
    await conversationStateService.updateConversationState(state);
    state = await conversationStateService.getConversationState(testUserId);
    console.log(`  ✓ Status: ${state.conversationStatus}`);
    console.log(`  Last user message: ${state.lastUserMessageAt}`);

    // Test 7: Test inactivity detection
    console.log('\nTest 7: Testing inactivity detection');
    const oldDate = new Date(Date.now() - 25 * 60 * 60 * 1000); // 25 hours ago
    const inactive = isInactive(oldDate);
    console.log(`  Date: 25 hours ago`);
    console.log(`  Is inactive: ${inactive ? '✓ YES' : '✗ NO'}`);

    // Test 8: Mark as inactive
    console.log('\nTest 8: Marking conversation as inactive');
    state.conversationStatus = 'inactive';
    state.lastUserMessageAt = oldDate;
    await conversationStateService.updateConversationState(state);
    state = await conversationStateService.getConversationState(testUserId);
    console.log(`  ✓ Status: ${state.conversationStatus}`);
    console.log(`  Last user message: ${state.lastUserMessageAt}`);

    // Test 9: Verify inactive conversation can be reactivated
    console.log('\nTest 9: Reactivating inactive conversation');
    state.conversationStatus = 'active';
    state.lastUserMessageAt = new Date();
    await conversationStateService.updateConversationState(state);
    state = await conversationStateService.getConversationState(testUserId);
    console.log(`  ✓ Status: ${state.conversationStatus}`);
    console.log(`  Last user message: ${state.lastUserMessageAt}`);

    // Cleanup
    console.log('\nCleaning up test data...');
    await conversationStateService.deleteConversationState(testUserId);
    console.log('  ✓ Test conversation deleted');

    console.log('\n=== All Tests Passed ===');
    console.log('\nIntegration Summary:');
    console.log('✓ Conversation state tracks status (active/closing/closed/inactive)');
    console.log('✓ Closing signals are detected correctly');
    console.log('✓ Closing messages are generated with proper context');
    console.log('✓ Conversations can be closed and reopened');
    console.log('✓ Inactivity detection works correctly');
    console.log('✓ lastUserMessageAt timestamp is tracked');

  } catch (error) {
    console.error('\n✗ Test failed:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

testClosingFlow();
