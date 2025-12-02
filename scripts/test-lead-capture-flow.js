#!/usr/bin/env node
/**
 * Test Lead Capture Flow
 * Simulates the exact flow to identify the loop issue
 */

// Mock the conversation state to test the logic
const mockConversationState = {
  userId: 'test-user',
  currentMode: 'bot',
  context: [],
  lastActivity: new Date(),
  leadProfile: null // Initially no lead profile
};

const mockConversationStateWithName = {
  userId: 'test-user',
  currentMode: 'bot',
  context: [],
  lastActivity: new Date(),
  leadProfile: {
    id: 'test-lead',
    phoneNumber: 'test-user',
    name: 'John', // Name is now present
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

// Mock message
const mockMessage = {
  from: 'test-user',
  text: 'My name is John',
  timestamp: Date.now(),
  messageId: 'test-msg-1',
  type: 'text'
};

console.log('🔍 Testing Lead Capture Flow');
console.log('=' .repeat(50));

// Test 1: Initial state (no name)
console.log('\n📝 Test 1: Initial routing (no name in state)');
console.log('Conversation State:', {
  hasLeadProfile: !!mockConversationState.leadProfile,
  leadProfileName: mockConversationState.leadProfile?.name || 'NOT SET'
});

// Simulate message router logic
function simulateRouting(conversationState, message) {
  // Check if user has provided name yet
  if (!conversationState.leadProfile?.name) {
    console.log('❌ Routing to lead_capture - no name found');
    return 'lead_capture';
  }
  
  console.log('✅ Routing to existing conversation - name found:', conversationState.leadProfile.name);
  return 'rag_agent';
}

const route1 = simulateRouting(mockConversationState, mockMessage);
console.log('Route Decision:', route1);

// Test 2: After name is captured (updated state)
console.log('\n📝 Test 2: After name capture (updated state)');
console.log('Conversation State:', {
  hasLeadProfile: !!mockConversationStateWithName.leadProfile,
  leadProfileName: mockConversationStateWithName.leadProfile?.name || 'NOT SET'
});

const route2 = simulateRouting(mockConversationStateWithName, mockMessage);
console.log('Route Decision:', route2);

// Test 3: Simulate the actual problem
console.log('\n📝 Test 3: The Problem - State not reloaded');
console.log('This is what happens in the current code:');
console.log('1. Load conversation state (no name)');
console.log('2. Route to lead_capture');
console.log('3. Lead capture updates state with name');
console.log('4. But routing decision was already made!');
console.log('');
console.log('💡 Solution: Reload state after successful lead capture');

console.log('\n🔧 Proposed Fix:');
console.log('In message-processor.ts, after lead capture:');
console.log('if (leadResult.leadCaptured) {');
console.log('  // Reload conversation state with updated name');
console.log('  conversationState = await conversationStateService.getConversationState(message.from);');
console.log('  // Re-route the message with updated state');
console.log('  const newRoute = messageRouter.routeMessage(message, conversationState);');
console.log('  // Process accordingly');
console.log('}');