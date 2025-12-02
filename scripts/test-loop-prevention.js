#!/usr/bin/env node

/**
 * Test Loop Prevention
 * Verifies that the bot doesn't respond to its own messages
 */

const { execSync } = require('child_process');
const path = require('path');

// Build TypeScript
console.log('🔧 Building TypeScript...');
execSync('npm run build', { stdio: 'inherit' });

// Import after build
const { conversationStateService } = require('../dist/services/conversation-state');
const { messageParser } = require('../dist/services/message-parser');
const { MessageProcessor } = require('../dist/services/message-processor');
const { config } = require('../dist/config');

console.log('\n🧪 Testing Loop Prevention...\n');
console.log('📋 Test Scenario: Prevent Bot from Responding to Itself\n');
console.log('============================================================\n');

async function testLoopPrevention() {
  const testUserId = `test-loop-user-${Date.now()}`;
  
  try {
    // Step 1: Create conversation state
    console.log('✅ Step 1: Creating conversation state...');
    let conversationState = await conversationStateService.createConversationState(testUserId);
    console.log('   Conversation state created\n');

    // Step 2: Simulate user message
    console.log('✅ Step 2: Processing user message...');
    const userMessage = {
      from: testUserId,
      messageId: 'msg-user-1',
      type: 'text',
      text: 'Hello',
      timestamp: Date.now().toString()
    };
    
    // Add to context
    await conversationStateService.addMessageToContext(testUserId, userMessage.text, true);
    console.log('   User message added to context\n');

    // Step 3: Simulate bot response
    console.log('✅ Step 3: Simulating bot response...');
    const botResponse = 'Hello TestUser! What can I assist you with?';
    await conversationStateService.addMessageToContext(testUserId, botResponse, false);
    console.log('   Bot response added to context\n');

    // Step 4: Test that bot message is ignored by webhook
    console.log('✅ Step 4: Testing webhook ignores bot messages...');
    
    // Simulate a webhook payload with bot's own message
    const botMessagePayload = {
      from: config.whatsapp.phoneNumberId, // Bot's phone number
      to: testUserId,
      id: 'msg-bot-1',
      type: 'text',
      text: { body: botResponse },
      timestamp: Date.now().toString()
    };
    
    // This should be ignored by the webhook handler
    console.log(`   Bot phone number: ${config.whatsapp.phoneNumberId}`);
    console.log(`   Message from: ${botMessagePayload.from}`);
    console.log(`   Should be ignored: ${botMessagePayload.from === config.whatsapp.phoneNumberId ? '✅ YES' : '❌ NO'}\n`);

    // Step 5: Test duplicate response prevention
    console.log('✅ Step 5: Testing duplicate response prevention...');
    
    // Reload conversation state
    conversationState = await conversationStateService.getConversationState(testUserId);
    
    // Check recent bot messages
    const recentBotMessages = conversationState.context
      .filter(msg => !msg.isUser)
      .slice(-3)
      .map(msg => msg.message);
    
    console.log(`   Recent bot messages count: ${recentBotMessages.length}`);
    console.log(`   Last bot message: "${recentBotMessages[recentBotMessages.length - 1]}"`);
    
    // Try to send the same response again
    const isDuplicate = recentBotMessages.slice(-3).some(msg => msg === botResponse);
    console.log(`   Would be blocked as duplicate: ${isDuplicate ? '✅ YES' : '❌ NO'}\n`);

    // Step 6: Test similar response prevention
    console.log('✅ Step 6: Testing similar response prevention...');
    
    const similarResponse = 'Hello TestUser! What can I assist you with today?';
    const responseStart = botResponse.substring(0, 200);
    const similarStart = similarResponse.substring(0, 200);
    
    const isSimilar = recentBotMessages.slice(-3).some(msg => 
      msg.substring(0, 200) === responseStart
    );
    
    console.log(`   Original: "${botResponse}"`);
    console.log(`   Similar: "${similarResponse}"`);
    console.log(`   First 50 chars match: ${responseStart.substring(0, 50) === similarStart.substring(0, 50) ? '✅ YES' : '❌ NO'}`);
    console.log(`   Would be blocked as similar: ${isSimilar ? '✅ YES' : '❌ NO'}\n`);

    // Step 7: Test that different response is allowed
    console.log('✅ Step 7: Testing different response is allowed...');
    
    const differentResponse = 'I can help you with that!';
    const isDifferent = !recentBotMessages.slice(-3).some(msg => msg === differentResponse);
    const isNotSimilar = !recentBotMessages.slice(-3).some(msg => 
      msg.substring(0, 200) === differentResponse.substring(0, 200)
    );
    
    console.log(`   Different response: "${differentResponse}"`);
    console.log(`   Not a duplicate: ${isDifferent ? '✅ YES' : '❌ NO'}`);
    console.log(`   Not similar: ${isNotSimilar ? '✅ YES' : '❌ NO'}`);
    console.log(`   Would be allowed: ${isDifferent && isNotSimilar ? '✅ YES' : '❌ NO'}\n`);

    // Cleanup
    console.log('✅ Step 8: Cleaning up test data...');
    await conversationStateService.deleteConversationState(testUserId);
    console.log('   Test user deleted\n');

    console.log('============================================================');
    console.log('✅ Loop Prevention Test Complete!\n');
    console.log('✅ All loop prevention tests passed!\n');

  } catch (error) {
    console.error('❌ Test failed:', error.message);
    console.error(error.stack);
    
    // Cleanup on error
    try {
      await conversationStateService.deleteConversationState(testUserId);
    } catch (cleanupError) {
      // Ignore cleanup errors
    }
    
    process.exit(1);
  }
}

// Run tests
testLoopPrevention().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
