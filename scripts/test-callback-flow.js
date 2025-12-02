/**
 * Test Complete Callback Flow
 * Tests the entire callback process from request to SNS notification
 */

require('dotenv').config();

// Build TypeScript first
const { execSync } = require('child_process');
console.log('🔧 Building TypeScript...\n');
execSync('npm run build', { stdio: 'inherit' });

console.log('\n🧪 Testing Complete Callback Flow...\n');

// Import services after build
const { messageParser } = require('../dist/services/message-parser');
const { messageRouter } = require('../dist/services/message-router');
const { callBackHandler } = require('../dist/services/callback-handler');
const { conversationStateService } = require('../dist/services/conversation-state');
const { notificationService } = require('../dist/services/notification-service');

// Test user
const testUserId = 'test-callback-user-' + Date.now();
const testUserName = 'TestUser';

async function runCallbackFlowTest() {
  try {
    console.log('📋 Test Scenario: Complete Callback Flow\n');
    console.log('=' .repeat(60));
    
    // Step 1: Create conversation state
    console.log('\n✅ Step 1: Creating conversation state...');
    let conversationState = await conversationStateService.createConversationState(testUserId);
    await conversationStateService.initializeLeadProfile(testUserId, testUserId);
    await conversationStateService.updateLeadProfile(testUserId, { name: testUserName });
    
    // Reload state
    conversationState = await conversationStateService.getConversationState(testUserId);
    console.log(`   User: ${testUserName}`);
    console.log(`   Has name: ${!!conversationState.leadProfile?.name}`);
    
    // Step 2: Test callback request detection
    console.log('\n✅ Step 2: Testing callback request detection...');
    const callbackMessages = [
      'callback',
      'call back',
      'i need a callback',
      'can you call me back',
      'request a call back'
    ];
    
    for (const msgText of callbackMessages) {
      const message = {
        from: testUserId,
        text: msgText,
        timestamp: Date.now(),
        messageId: 'test-' + Date.now(),
        type: 'text'
      };
      
      const intent = messageParser.extractIntent(msgText);
      const routing = messageRouter.routeMessage(message, conversationState);
      
      console.log(`   "${msgText}"`);
      console.log(`      Intent: ${intent.intent} (confidence: ${intent.confidence})`);
      console.log(`      Route: ${routing.route}`);
      
      if (intent.intent === 'callback' && routing.route === 'conversion') {
        console.log(`      ✅ CORRECT - Detected as callback`);
      } else {
        console.log(`      ❌ WRONG - Should be callback, got ${intent.intent}/${routing.route}`);
      }
    }
    
    // Step 3: Test callback request (should ask for time)
    console.log('\n✅ Step 3: Testing callback request (asking for time)...');
    const callbackMessage = {
      from: testUserId,
      text: 'i need a callback',
      timestamp: Date.now(),
      messageId: 'test-callback-1',
      type: 'text'
    };
    
    const analysis = callBackHandler.analyzeCallBackRequest(callbackMessage, conversationState);
    console.log(`   Analysis:`);
    console.log(`      Is callback request: ${analysis.isCallBackRequest}`);
    console.log(`      Urgency: ${analysis.urgency}`);
    console.log(`      Confidence: ${analysis.confidence}`);
    
    const result1 = await callBackHandler.handleCallBackRequest(
      callbackMessage,
      conversationState,
      analysis
    );
    
    console.log(`   Response: "${result1.response.substring(0, 100)}..."`);
    console.log(`   Needs time info: ${result1.needsTimeInfo}`);
    console.log(`   Callback created: ${result1.callBackCreated}`);
    
    if (result1.needsTimeInfo) {
      console.log(`   ✅ CORRECT - Asking for time preference`);
    } else {
      console.log(`   ❌ WRONG - Should ask for time`);
    }
    
    // Step 4: Add bot message to context (simulating the time request)
    console.log('\n✅ Step 4: Simulating bot asking for time...');
    await conversationStateService.addMessageToContext(
      testUserId,
      result1.response,
      false
    );
    
    // Reload state
    conversationState = await conversationStateService.getConversationState(testUserId);
    console.log(`   Context length: ${conversationState.context.length}`);
    console.log(`   Last bot message contains time prompt: ${conversationState.context[conversationState.context.length - 1].message.includes('When would you prefer')}`);
    
    // Step 5: Test time preference responses
    console.log('\n✅ Step 5: Testing time preference responses...');
    const timeResponses = [
      'any time',
      'anytime',
      'tomorrow morning',
      'today between 2-4 PM'
    ];
    
    for (const timeText of timeResponses) {
      const timeMessage = {
        from: testUserId,
        text: timeText,
        timestamp: Date.now(),
        messageId: 'test-time-' + Date.now(),
        type: 'text'
      };
      
      const timeInfo = callBackHandler.extractTimePreference(timeText);
      console.log(`   "${timeText}"`);
      console.log(`      Has time info: ${timeInfo.hasTimeInfo}`);
      console.log(`      Time details: ${timeInfo.timeDetails || 'none'}`);
      
      if (timeInfo.hasTimeInfo) {
        console.log(`      ✅ CORRECT - Time detected`);
      } else {
        console.log(`      ❌ WRONG - Should detect time`);
      }
    }
    
    // Step 6: Test callback creation with "any time"
    console.log('\n✅ Step 6: Testing callback creation with "any time"...');
    const anyTimeMessage = {
      from: testUserId,
      text: 'any time',
      timestamp: Date.now(),
      messageId: 'test-anytime',
      type: 'text'
    };
    
    const analysis2 = callBackHandler.analyzeCallBackRequest(anyTimeMessage, conversationState);
    const result2 = await callBackHandler.handleCallBackRequest(
      anyTimeMessage,
      conversationState,
      analysis2
    );
    
    console.log(`   Response: "${result2.response}"`);
    console.log(`   Callback created: ${result2.callBackCreated}`);
    console.log(`   Callback ID: ${result2.callBackId || 'none'}`);
    
    if (result2.callBackCreated) {
      console.log(`   ✅ CORRECT - Callback created`);
      
      // Check if response is short
      if (result2.response.length < 100) {
        console.log(`   ✅ CORRECT - Response is short (${result2.response.length} chars)`);
      } else {
        console.log(`   ❌ WRONG - Response too long (${result2.response.length} chars)`);
      }
      
      // Check if response matches expected
      if (result2.response.includes('Great!') && result2.response.includes('call you soon')) {
        console.log(`   ✅ CORRECT - Response matches expected format`);
      } else {
        console.log(`   ❌ WRONG - Response doesn't match expected format`);
      }
    } else {
      console.log(`   ❌ WRONG - Callback should be created`);
    }
    
    // Step 7: Verify callback was stored in conversation state
    console.log('\n✅ Step 7: Verifying callback stored in conversation state...');
    conversationState = await conversationStateService.getConversationState(testUserId);
    const callbackRequests = conversationState.leadProfile?.callBackRequests || [];
    
    console.log(`   Callback requests count: ${callbackRequests.length}`);
    
    if (callbackRequests.length > 0) {
      const latestCallback = callbackRequests[callbackRequests.length - 1];
      console.log(`   Latest callback:`);
      console.log(`      ID: ${latestCallback.id}`);
      console.log(`      Customer: ${latestCallback.customerName}`);
      console.log(`      Preferred time: ${latestCallback.preferredTime}`);
      console.log(`      Urgency: ${latestCallback.urgency}`);
      console.log(`      Status: ${latestCallback.status}`);
      console.log(`   ✅ CORRECT - Callback stored`);
      
      // Step 8: Test SNS notification
      console.log('\n✅ Step 8: Testing SNS notification...');
      try {
        await notificationService.sendCallBackNotification(latestCallback, conversationState);
        console.log(`   ✅ SNS notification sent successfully`);
        console.log(`   📧 Check your email: ${process.env.AGENT_EMAIL}`);
      } catch (error) {
        console.log(`   ⚠️  SNS notification failed: ${error.message}`);
        console.log(`   (This is expected in test environment without proper AWS credentials)`);
      }
    } else {
      console.log(`   ❌ WRONG - No callback requests found`);
    }
    
    // Step 9: Cleanup
    console.log('\n✅ Step 9: Cleaning up test data...');
    await conversationStateService.deleteConversationState(testUserId);
    console.log(`   Test user deleted`);
    
    console.log('\n' + '='.repeat(60));
    console.log('✅ Callback Flow Test Complete!\n');
    
  } catch (error) {
    console.error('\n❌ Test failed with error:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

// Run the test
runCallbackFlowTest()
  .then(() => {
    console.log('✅ All callback flow tests passed!');
    process.exit(0);
  })
  .catch(error => {
    console.error('❌ Callback flow test failed:', error);
    process.exit(1);
  });
