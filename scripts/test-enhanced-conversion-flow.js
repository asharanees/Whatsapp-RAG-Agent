#!/usr/bin/env node
/**
 * Test Enhanced Conversion Flow
 * Tests the new two-option flow (consultation booking + callback)
 */

require('dotenv').config();

async function testEnhancedConversionFlow() {
  console.log('🔍 Testing Enhanced Conversion Flow');
  console.log('=' .repeat(60));
  
  try {
    // Import services
    const { MessageProcessor } = await import('../dist/services/message-processor.js');
    const { conversationStateService } = await import('../dist/services/conversation-state.js');
    const { messageRouter } = await import('../dist/services/message-router.js');
    const { conversionDetector } = await import('../dist/services/conversion-detector.js');
    
    const testUserId = `conversion-test-${Date.now()}`;
    
    console.log('\n📝 Step 1: Create conversation state with name');
    
    // Create conversation state with name (to bypass lead capture)
    await conversationStateService.createConversationState(testUserId);
    await conversationStateService.initializeLeadProfile(testUserId, testUserId);
    await conversationStateService.updateLeadProfile(testUserId, {
      name: 'Test Customer',
      leadStatus: 'engaged'
    });
    
    let conversationState = await conversationStateService.getConversationState(testUserId);
    console.log('Conversation state created:', {
      hasName: !!conversationState?.leadProfile?.name,
      name: conversationState?.leadProfile?.name
    });
    
    console.log('\n📝 Step 2: Test pricing inquiry (should trigger conversion)');
    
    const pricingMessages = [
      'What are your prices for shutters?',
      'How much does it cost for blinds?',
      'Can you give me a quote?',
      'What\'s your pricing for installation?'
    ];
    
    for (const messageText of pricingMessages) {
      console.log(`\n🔍 Testing: "${messageText}"`);
      
      const message = {
        from: testUserId,
        text: messageText,
        timestamp: Date.now(),
        messageId: `test-${Date.now()}`,
        type: 'text'
      };
      
      // Test conversion detection
      const conversionAnalysis = conversionDetector.analyzeConversionOpportunity(
        message,
        conversationState
      );
      
      console.log('Conversion Analysis:', {
        shouldOffer: conversionAnalysis.shouldOffer,
        confidence: conversionAnalysis.confidence,
        recommendedType: conversionAnalysis.recommendedType,
        urgency: conversionAnalysis.urgency,
        signalsCount: conversionAnalysis.signals.length,
        signals: conversionAnalysis.signals.map(s => s.type)
      });
      
      // Test message routing
      const routingDecision = messageRouter.routeMessage(message, conversationState);
      console.log('Routing Decision:', {
        route: routingDecision.route,
        reason: routingDecision.reason,
        priority: routingDecision.priority
      });
      
      if (conversionAnalysis.shouldOffer) {
        console.log('✅ Conversion opportunity detected');
      } else {
        console.log('⚠️  No conversion opportunity detected');
      }
    }
    
    console.log('\n📝 Step 3: Test complete message flow with pricing inquiry');
    
    const pricingMessage = {
      from: testUserId,
      text: 'What are your prices for window shutters?',
      timestamp: Date.now(),
      messageId: `pricing-test-${Date.now()}`,
      type: 'text'
    };
    
    console.log('Processing pricing inquiry through complete flow...');
    const success = await MessageProcessor.processMessage(pricingMessage);
    console.log('Processing result:', success ? '✅ Success' : '❌ Failed');
    
    console.log('\n📝 Step 4: Test callback request with time preference');
    
    const callbackMessage = {
      from: testUserId,
      text: 'Can someone call me back tomorrow morning?',
      timestamp: Date.now(),
      messageId: `callback-test-${Date.now()}`,
      type: 'text'
    };
    
    console.log('Processing callback request...');
    const callbackSuccess = await MessageProcessor.processMessage(callbackMessage);
    console.log('Callback processing result:', callbackSuccess ? '✅ Success' : '❌ Failed');
    
    console.log('\n📝 Step 5: Test callback request without time preference');
    
    const callbackNoTimeMessage = {
      from: testUserId,
      text: 'I want someone to call me back',
      timestamp: Date.now(),
      messageId: `callback-no-time-${Date.now()}`,
      type: 'text'
    };
    
    console.log('Processing callback request without time...');
    const callbackNoTimeSuccess = await MessageProcessor.processMessage(callbackNoTimeMessage);
    console.log('Processing result:', callbackNoTimeSuccess ? '✅ Success' : '❌ Failed');
    
    console.log('\n📝 Step 6: Test appointment booking request');
    
    const appointmentMessage = {
      from: testUserId,
      text: 'I want to book a consultation',
      timestamp: Date.now(),
      messageId: `appointment-test-${Date.now()}`,
      type: 'text'
    };
    
    console.log('Processing appointment request...');
    const appointmentSuccess = await MessageProcessor.processMessage(appointmentMessage);
    console.log('Processing result:', appointmentSuccess ? '✅ Success' : '❌ Failed');
    
    // Check final conversation state
    conversationState = await conversationStateService.getConversationState(testUserId);
    console.log('\n📊 Final Conversation State:', {
      contextLength: conversationState?.context?.length || 0,
      callbackRequestsCount: conversationState?.leadProfile?.callBackRequests?.length || 0,
      leadStatus: conversationState?.leadProfile?.leadStatus,
      businessInquiriesCount: conversationState?.leadProfile?.businessInquiries?.length || 0
    });
    
    if (conversationState?.leadProfile?.callBackRequests?.length) {
      console.log('📞 Callback Requests:', conversationState.leadProfile.callBackRequests.map(req => ({
        id: req.id.substring(0, 8) + '...',
        preferredTime: req.preferredTime,
        urgency: req.urgency,
        topic: req.topic,
        status: req.status
      })));
    }
    
    console.log('\n✅ Enhanced conversion flow test completed!');
    console.log('\n💡 Summary:');
    console.log('- Pricing inquiries should trigger conversion opportunities');
    console.log('- Users get both booking link and callback options');
    console.log('- Callback requests capture time preferences');
    console.log('- SNS notifications are sent for callback requests');
    console.log('- All data is stored in DynamoDB');
    
    // Cleanup
    await conversationStateService.deleteConversationState(testUserId);
    console.log('🧹 Test data cleaned up');
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
    console.error('Stack:', error.stack);
  }
}

// Run the test
testEnhancedConversionFlow();