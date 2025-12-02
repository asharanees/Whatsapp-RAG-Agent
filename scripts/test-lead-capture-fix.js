#!/usr/bin/env node
/**
 * Test Lead Capture Fix
 * Simulates the complete flow to verify the fix works
 */

require('dotenv').config();

async function testLeadCaptureFlow() {
  console.log('🔍 Testing Lead Capture Fix');
  console.log('=' .repeat(50));
  
  try {
    // Import the services
    const { MessageProcessor } = await import('../dist/services/message-processor.js');
    const { conversationStateService } = await import('../dist/services/conversation-state.js');
    
    const testUserId = `test-user-${Date.now()}`;
    
    console.log('\n📝 Step 1: Send initial message (should ask for name)');
    const message1 = {
      from: testUserId,
      text: 'Hello, I need help',
      timestamp: Date.now(),
      messageId: `msg-1-${Date.now()}`,
      type: 'text'
    };
    
    console.log('Processing message:', message1.text);
    await MessageProcessor.processMessage(message1);
    
    // Check conversation state
    let state = await conversationStateService.getConversationState(testUserId);
    console.log('Conversation state after message 1:', {
      hasLeadProfile: !!state?.leadProfile,
      hasName: !!state?.leadProfile?.name,
      name: state?.leadProfile?.name || 'NOT_SET'
    });
    
    console.log('\n📝 Step 2: Send name (should capture and continue)');
    const message2 = {
      from: testUserId,
      text: 'My name is John Smith',
      timestamp: Date.now(),
      messageId: `msg-2-${Date.now()}`,
      type: 'text'
    };
    
    console.log('Processing message:', message2.text);
    await MessageProcessor.processMessage(message2);
    
    // Check conversation state after name
    state = await conversationStateService.getConversationState(testUserId);
    console.log('Conversation state after message 2:', {
      hasLeadProfile: !!state?.leadProfile,
      hasName: !!state?.leadProfile?.name,
      name: state?.leadProfile?.name || 'NOT_SET'
    });
    
    console.log('\n📝 Step 3: Send follow-up message (should go to RAG, not lead capture)');
    const message3 = {
      from: testUserId,
      text: 'What services do you offer?',
      timestamp: Date.now(),
      messageId: `msg-3-${Date.now()}`,
      type: 'text'
    };
    
    console.log('Processing message:', message3.text);
    await MessageProcessor.processMessage(message3);
    
    // Final state check
    state = await conversationStateService.getConversationState(testUserId);
    console.log('Final conversation state:', {
      hasLeadProfile: !!state?.leadProfile,
      hasName: !!state?.leadProfile?.name,
      name: state?.leadProfile?.name || 'NOT_SET',
      contextLength: state?.context?.length || 0
    });
    
    console.log('\n✅ Test completed successfully!');
    console.log('💡 Check the logs above to see if routing worked correctly');
    
    // Cleanup
    await conversationStateService.deleteConversationState(testUserId);
    console.log('🧹 Test data cleaned up');
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
    console.error('Stack:', error.stack);
  }
}

// Run the test
testLeadCaptureFlow();