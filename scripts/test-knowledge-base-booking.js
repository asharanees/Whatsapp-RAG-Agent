#!/usr/bin/env node
/**
 * Test Knowledge Base Booking Link Retrieval
 * Tests if the system can find booking links from the knowledge base
 */

require('dotenv').config();

async function testKnowledgeBaseBooking() {
  console.log('🔍 Testing Knowledge Base Booking Link Retrieval');
  console.log('=' .repeat(60));
  
  try {
    // Import the services
    const { appointmentHandler } = await import('../dist/services/appointment-handler.js');
    const { bedrockRAGService } = await import('../dist/services/bedrock-rag.js');
    
    console.log('\n📝 Step 1: Test direct knowledge base queries for booking info');
    
    const bookingQueries = [
      'booking link for appointment',
      'schedule consultation appointment link',
      'book appointment online',
      'appointment booking link',
      'schedule appointment',
      'booking calendar link',
      'how to book appointment',
      'appointment scheduling'
    ];
    
    // Mock conversation state
    const mockConversationState = {
      userId: 'booking-test',
      currentMode: 'bot',
      context: [],
      lastActivity: new Date()
    };
    
    for (const query of bookingQueries) {
      console.log(`\n🔍 Testing query: "${query}"`);
      
      try {
        const ragResponse = await bedrockRAGService.queryKnowledgeBase(
          query,
          mockConversationState,
          'System'
        );
        
        // Look for URLs in the response
        const urlRegex = /https?:\/\/[^\s<>"{}|\\^`[\]]+/g;
        const urls = ragResponse.answer.match(urlRegex);
        
        console.log('RAG Response:', {
          confidence: ragResponse.confidence,
          sourcesCount: ragResponse.sources.length,
          hasUrls: !!urls,
          urlCount: urls ? urls.length : 0,
          responsePreview: ragResponse.answer.substring(0, 150) + '...'
        });
        
        if (urls && urls.length > 0) {
          console.log('📎 URLs found:', urls);
          
          // Filter for likely booking links
          const bookingUrls = urls.filter(url => 
            url.toLowerCase().includes('calendar') ||
            url.toLowerCase().includes('booking') ||
            url.toLowerCase().includes('appointment') ||
            url.toLowerCase().includes('schedule') ||
            url.toLowerCase().includes('meet') ||
            url.toLowerCase().includes('book')
          );
          
          if (bookingUrls.length > 0) {
            console.log('✅ Potential booking links found:', bookingUrls);
          } else {
            console.log('⚠️  URLs found but none appear to be booking links');
          }
        } else {
          console.log('❌ No URLs found in response');
        }
        
      } catch (error) {
        console.error('❌ Query failed:', error.message);
      }
    }
    
    console.log('\n📝 Step 2: Test appointment handler booking link retrieval');
    
    const serviceTypes = ['consultation', 'demo', 'assessment', 'general'];
    
    for (const serviceType of serviceTypes) {
      console.log(`\n🔍 Testing service type: "${serviceType}"`);
      
      // We need to access the private method, so we'll test the full appointment flow
      const mockMessage = {
        from: 'booking-test-user',
        text: `I want to book a ${serviceType}`,
        timestamp: Date.now(),
        messageId: `booking-test-${Date.now()}`,
        type: 'text'
      };
      
      const mockConversationStateWithName = {
        userId: 'booking-test-user',
        currentMode: 'bot',
        context: [],
        lastActivity: new Date(),
        leadProfile: {
          id: 'test-lead',
          phoneNumber: 'booking-test-user',
          name: 'Test User',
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
      
      try {
        const appointmentResponse = await appointmentHandler.handleAppointmentRequest(
          mockMessage,
          mockConversationStateWithName
        );
        
        console.log('Appointment Handler Response:', {
          success: appointmentResponse.success,
          hasBookingLink: !!appointmentResponse.bookingLink,
          bookingLink: appointmentResponse.bookingLink || 'NOT_PROVIDED',
          linkType: appointmentResponse.linkType,
          instructionsPreview: appointmentResponse.instructions.substring(0, 100) + '...'
        });
        
        if (appointmentResponse.success && appointmentResponse.bookingLink) {
          console.log('✅ Booking link successfully retrieved from knowledge base');
        } else {
          console.log('⚠️  No booking link found - system will offer callback instead');
        }
        
      } catch (error) {
        console.error('❌ Appointment handler failed:', error.message);
      }
    }
    
    console.log('\n📝 Step 3: Test complete message flow with appointment request');
    
    const { MessageProcessor } = await import('../dist/services/message-processor.js');
    const { conversationStateService } = await import('../dist/services/conversation-state.js');
    
    const testUserId = `appointment-flow-test-${Date.now()}`;
    
    // Create conversation state with name
    await conversationStateService.createConversationState(testUserId);
    await conversationStateService.initializeLeadProfile(testUserId, testUserId);
    await conversationStateService.updateLeadProfile(testUserId, {
      name: 'Test User',
      leadStatus: 'engaged'
    });
    
    const appointmentMessage = {
      from: testUserId,
      text: 'I want to book an appointment',
      timestamp: Date.now(),
      messageId: `appointment-msg-${Date.now()}`,
      type: 'text'
    };
    
    console.log('\n🔄 Processing appointment request through complete flow...');
    
    const success = await MessageProcessor.processMessage(appointmentMessage);
    
    console.log('Complete flow result:', success ? '✅ Success' : '❌ Failed');
    
    // Cleanup
    await conversationStateService.deleteConversationState(testUserId);
    
    console.log('\n✅ Knowledge base booking test completed!');
    console.log('\n💡 Summary:');
    console.log('- The system now queries your knowledge base for booking links');
    console.log('- If no booking link is found, it offers callback instead');
    console.log('- Make sure your knowledge base contains appointment/booking information');
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
    console.error('Stack:', error.stack);
  }
}

// Run the test
testKnowledgeBaseBooking();