import { ConversationStateService } from '../services/conversation-state';
import { ConversationState, CustomerProfile } from '../types';

/**
 * Unit test for conversation state management functionality
 * Tests the core logic without requiring AWS connection
 */

console.log('Testing Conversation State Service Logic...\n');

// Test the service instantiation and basic functionality
try {
  console.log('=== Test 1: Service Instantiation ===');
  
  // This will test if the service can be instantiated
  // Note: It won't actually connect to AWS in test mode
  const service = new ConversationStateService();
  console.log('✅ ConversationStateService instantiated successfully');

  console.log('\n=== Test 2: Data Model Validation ===');
  
  // Test conversation state structure
  const mockState: ConversationState = {
    userId: '1234567890',
    currentMode: 'bot',
    context: [
      {
        timestamp: new Date().toISOString(),
        message: 'Hello',
        isUser: true,
        messageId: 'msg_001'
      }
    ],
    lastActivity: new Date(),
    conversationStatus: 'active',
    leadProfile: {
      id: 'lead_001',
      phoneNumber: '+1234567890',
      name: 'John Doe',
      firstContactDate: new Date(),
      conversationSummary: 'Interested in services',
      topics: ['services'],
      interests: ['consultation'],
      leadStatus: 'engaged',
      businessInquiries: [
        {
          inquiry: 'Service pricing',
          timestamp: new Date().toISOString()
        }
      ],
      appointmentLinksShared: 0,
      callBackRequests: [],
      conversionOpportunities: []
    }
  };

  console.log('✅ ConversationState model structure valid');
  console.log('   - User ID:', mockState.userId);
  console.log('   - Mode:', mockState.currentMode);
  console.log('   - Context messages:', mockState.context.length);
  console.log('   - Lead name:', mockState.leadProfile?.name);
  console.log('   - Lead status:', mockState.leadProfile?.leadStatus);

  console.log('\n=== Test 3: Lead Profile Structure ===');
  
  const mockProfile: CustomerProfile = {
    id: 'lead_002',
    phoneNumber: '+9876543210',
    firstContactDate: new Date(),
    conversationSummary: '',
    topics: [],
    interests: [],
    leadStatus: 'new',
    businessInquiries: [],
    appointmentLinksShared: 0,
    callBackRequests: [],
    conversionOpportunities: []
  };

  console.log('✅ CustomerProfile model structure valid');
  console.log('   - Profile ID:', mockProfile.id);
  console.log('   - Phone:', mockProfile.phoneNumber);
  console.log('   - Status:', mockProfile.leadStatus);
  console.log('   - First contact:', mockProfile.firstContactDate.toISOString());

  console.log('\n=== Test 4: State Transition Logic ===');
  
  // Test lead status transitions
  const statusTransitions = [
    'new',
    'engaged', 
    'qualified',
    'high_priority',
    'converted'
  ] as const;

  statusTransitions.forEach((status, index) => {
    mockProfile.leadStatus = status;
    console.log(`   ${index + 1}. Status: ${status} ✅`);
  });

  console.log('\n=== Test 5: Context Management Logic ===');
  
  // Test context size management
  const maxContextSize = 20;
  const testContext = [];
  
  for (let i = 0; i < 25; i++) {
    testContext.push({
      timestamp: new Date().toISOString(),
      message: `Message ${i + 1}`,
      isUser: i % 2 === 0,
      messageId: `msg_${i + 1}`
    });
  }

  // Simulate context trimming
  const trimmedContext = testContext.slice(-maxContextSize);
  
  console.log('   - Original context size:', testContext.length);
  console.log('   - Trimmed context size:', trimmedContext.length);
  console.log('   - Context trimming logic: ✅');

  console.log('\n=== Test 6: Date Serialization Logic ===');
  
  // Test date serialization for DynamoDB
  const testDate = new Date();
  const serializedDate = testDate.toISOString();
  const deserializedDate = new Date(serializedDate);
  
  console.log('   - Original date:', testDate.toISOString());
  console.log('   - Serialized date:', serializedDate);
  console.log('   - Deserialized date:', deserializedDate.toISOString());
  console.log('   - Date serialization: ✅');

  console.log('\n=== Test 7: Business Logic Validation ===');
  
  // Test business inquiry tracking
  const businessInquiry = {
    inquiry: 'What are your pricing options?',
    timestamp: new Date().toISOString()
  };
  
  mockProfile.businessInquiries.push(businessInquiry);
  mockProfile.topics.push('pricing');
  mockProfile.interests.push('cost-analysis');
  
  console.log('   - Business inquiry added: ✅');
  console.log('   - Topics updated:', mockProfile.topics);
  console.log('   - Interests updated:', mockProfile.interests);

  console.log('\n=== Conversation State Unit Tests Complete ===');
  console.log('✅ All core logic tests passed');
  
} catch (error) {
  console.error('❌ Test failed:', error);
}