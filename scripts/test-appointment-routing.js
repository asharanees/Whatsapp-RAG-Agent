#!/usr/bin/env node
/**
 * Test Appointment Routing
 * Tests if appointment requests are properly detected and routed
 */

require('dotenv').config();

async function testAppointmentRouting() {
  console.log('🔍 Testing Appointment Routing');
  console.log('=' .repeat(50));
  
  try {
    // Import the services
    const { messageParser } = await import('../dist/services/message-parser.js');
    const { messageRouter } = await import('../dist/services/message-router.js');
    
    // Test messages that should trigger appointment routing
    const appointmentMessages = [
      'I want to book an appointment',
      'Can I schedule a consultation?',
      'I need to book a meeting',
      'Schedule an appointment please',
      'Book me a consultation',
      'I want to schedule a demo',
      'Can we set up a meeting?',
      'I need an appointment'
    ];
    
    // Mock conversation state with name (to bypass lead capture)
    const mockConversationState = {
      userId: 'test-user',
      currentMode: 'bot',
      context: [],
      lastActivity: new Date(),
      leadProfile: {
        id: 'test-lead',
        phoneNumber: 'test-user',
        name: 'Ashar',
        firstContactDate: new Date(),
        conversationSummary: '',
        topics: [],
        interests: [],
        leadStatus: 'engaged',
        businessInquiries: [],
        appointmentLinksShared: 0,
        callBackRequests: [],
        conversionOpportunities: []
      }
    };
    
    console.log('\n📝 Testing Intent Detection:');
    
    for (const messageText of appointmentMessages) {
      console.log(`\n🔍 Testing: "${messageText}"`);
      
      // Test intent extraction
      const intentAnalysis = messageParser.extractIntent(messageText);
      console.log('Intent Analysis:', {
        intent: intentAnalysis.intent,
        confidence: intentAnalysis.confidence,
        keywords: intentAnalysis.keywords
      });
      
      // Test message routing
      const mockMessage = {
        from: 'test-user',
        text: messageText,
        timestamp: Date.now(),
        messageId: `test-${Date.now()}`,
        type: 'text'
      };
      
      const routingDecision = messageRouter.routeMessage(mockMessage, mockConversationState);
      console.log('Routing Decision:', {
        route: routingDecision.route,
        reason: routingDecision.reason,
        priority: routingDecision.priority
      });
      
      // Check if it's routed correctly
      if (routingDecision.route === 'conversion' && routingDecision.metadata?.conversionType === 'appointment') {
        console.log('✅ Correctly routed to appointment handling');
      } else if (routingDecision.route === 'conversion') {
        console.log('⚠️  Routed to conversion but not appointment type');
      } else {
        console.log('❌ NOT routed to appointment handling');
      }
    }
    
    console.log('\n📝 Testing Appointment Handler:');
    
    const { appointmentHandler } = await import('../dist/services/appointment-handler.js');
    
    const testMessage = {
      from: 'test-user',
      text: 'I want to book a consultation',
      timestamp: Date.now(),
      messageId: 'test-appointment',
      type: 'text'
    };
    
    try {
      const appointmentResponse = await appointmentHandler.handleAppointmentRequest(
        testMessage,
        mockConversationState
      );
      
      console.log('Appointment Handler Response:', {
        success: appointmentResponse.success,
        hasBookingLink: !!appointmentResponse.bookingLink,
        bookingLink: appointmentResponse.bookingLink,
        linkType: appointmentResponse.linkType,
        instructionsPreview: appointmentResponse.instructions.substring(0, 100) + '...'
      });
      
      if (appointmentResponse.bookingLink?.includes('calendly.com/business')) {
        console.log('❌ Still using placeholder booking link!');
      } else if (appointmentResponse.bookingLink?.includes('sunshadesshuttersuk')) {
        console.log('✅ Using correct business booking link');
      } else {
        console.log('⚠️  Unexpected booking link format');
      }
      
    } catch (error) {
      console.error('❌ Appointment handler failed:', error.message);
    }
    
    console.log('\n✅ Appointment routing test completed!');
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
    console.error('Stack:', error.stack);
  }
}

// Run the test
testAppointmentRouting();