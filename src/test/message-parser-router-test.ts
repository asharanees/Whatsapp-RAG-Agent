import { messageParser } from '../services/message-parser';
import { messageRouter } from '../services/message-router';
import { WhatsAppMessagePayload, ConversationState, CustomerProfile } from '../types';

/**
 * Test script for message parser and router functionality
 */

console.log('Testing Message Parser and Router...\n');

// Test 1: Message Parser - Text Message
console.log('=== Test 1: Parse Text Message ===');
const textPayload: WhatsAppMessagePayload = {
  from: '1234567890',
  id: 'msg_001',
  timestamp: '1700000000',
  type: 'text',
  text: {
    body: 'Hello, I need help with your services'
  }
};

const parsedMessage = messageParser.parseMessage(textPayload);
console.log('Parsed message:', parsedMessage);
console.log('Valid:', parsedMessage ? 'Yes' : 'No');

if (parsedMessage) {
  // Test 2: Intent Extraction
  console.log('\n=== Test 2: Intent Extraction ===');
  const intent = messageParser.extractIntent(parsedMessage.text);
  console.log('Intent analysis:', intent);

  // Test 3: Message Routing - New User
  console.log('\n=== Test 3: Route New User Message ===');
  const newUserRoute = messageRouter.routeMessage(parsedMessage);
  console.log('New user routing:', newUserRoute);

  // Test 4: Message Routing - Existing User with Lead Profile
  console.log('\n=== Test 4: Route Existing User Message ===');
  const leadProfile: CustomerProfile = {
    id: 'lead_001',
    phoneNumber: '1234567890',
    name: 'John Doe',
    firstContactDate: new Date(),
    conversationSummary: 'Interested in services',
    topics: ['services'],
    interests: ['consultation'],
    leadStatus: 'engaged',
    businessInquiries: [],
    appointmentLinksShared: 0,
    callBackRequests: [],
    conversionOpportunities: []
  };

  const conversationState: ConversationState = {
    userId: '1234567890',
    currentMode: 'bot',
    context: [
      {
        timestamp: new Date().toISOString(),
        message: 'Hello',
        isUser: true,
        messageId: 'msg_000'
      }
    ],
    lastActivity: new Date(),
    conversationStatus: 'active',
    leadProfile
  };

  const existingUserRoute = messageRouter.routeMessage(parsedMessage, conversationState);
  console.log('Existing user routing:', existingUserRoute);

  // Test 5: Different Intent Types
  console.log('\n=== Test 5: Different Intent Types ===');
  
  const testMessages = [
    'I want to book an appointment',
    'Can you call me back?',
    'I need to speak to a human',
    'What are your prices?',
    'Hi there!'
  ];

  testMessages.forEach((text, index) => {
    const testPayload: WhatsAppMessagePayload = {
      from: '1234567890',
      id: `msg_${index + 2}`,
      timestamp: (1700000000 + index).toString(),
      type: 'text',
      text: { body: text }
    };

    const parsed = messageParser.parseMessage(testPayload);
    if (parsed) {
      const intent = messageParser.extractIntent(parsed.text);
      const route = messageRouter.routeMessage(parsed, conversationState);
      
      console.log(`Message: "${text}"`);
      console.log(`  Intent: ${intent.intent} (${intent.confidence})`);
      console.log(`  Route: ${route.route} - ${route.reason}`);
      console.log('');
    }
  });

  // Test 6: Conversion Opportunity Detection
  console.log('\n=== Test 6: Conversion Opportunity Detection ===');
  
  const longConversationState: ConversationState = {
    ...conversationState,
    context: [
      { timestamp: new Date().toISOString(), message: 'Hello', isUser: true, messageId: 'msg1' },
      { timestamp: new Date().toISOString(), message: 'Hi! How can I help?', isUser: false, messageId: 'msg2' },
      { timestamp: new Date().toISOString(), message: 'Tell me about your services', isUser: true, messageId: 'msg3' },
      { timestamp: new Date().toISOString(), message: 'We offer...', isUser: false, messageId: 'msg4' },
      { timestamp: new Date().toISOString(), message: 'What are the prices?', isUser: true, messageId: 'msg5' },
      { timestamp: new Date().toISOString(), message: 'Our pricing...', isUser: false, messageId: 'msg6' },
    ]
  };

  const priceInquiry: WhatsAppMessagePayload = {
    from: '1234567890',
    id: 'msg_price',
    timestamp: '1700000010',
    type: 'text',
    text: { body: 'How much does it cost?' }
  };

  const priceParsed = messageParser.parseMessage(priceInquiry);
  if (priceParsed) {
    const shouldOffer = messageRouter.shouldOfferConversion(
      priceParsed, 
      longConversationState,
      { confidence: 0.5 }
    );
    console.log('Should offer conversion for price inquiry:', shouldOffer);
  }
}

console.log('\n=== Message Parser and Router Tests Complete ===');