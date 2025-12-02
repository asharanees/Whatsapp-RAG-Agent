import { conversationStateService } from '../services/conversation-state';
import { ConversationState, CustomerProfile } from '../types';

/**
 * Test script for conversation state management functionality
 * Note: This test uses mock data and doesn't actually connect to DynamoDB
 */

console.log('Testing Conversation State Management...\n');

// Mock user data
const testUserId = '1234567890';
const testPhoneNumber = '+1234567890';

async function runTests() {
  try {
    console.log('=== Test 1: Create New Conversation State ===');
    
    // Test creating new conversation state
    const newState = await conversationStateService.createConversationState(testUserId);
    console.log('New conversation state created:', {
      userId: newState.userId,
      mode: newState.currentMode,
      contextLength: newState.context.length,
      hasLeadProfile: !!newState.leadProfile
    });

    console.log('\n=== Test 2: Initialize Lead Profile ===');
    
    // Test initializing lead profile
    const profileInitialized = await conversationStateService.initializeLeadProfile(testUserId, testPhoneNumber);
    console.log('Lead profile initialized:', profileInitialized);

    console.log('\n=== Test 3: Add Messages to Context ===');
    
    // Test adding messages to context
    const messages = [
      { text: 'Hello, I need help', isUser: true },
      { text: 'Hi! How can I assist you today?', isUser: false },
      { text: 'I want to know about your services', isUser: true },
      { text: 'We offer various services...', isUser: false }
    ];

    for (const msg of messages) {
      const added = await conversationStateService.addMessageToContext(
        testUserId, 
        msg.text, 
        msg.isUser
      );
      console.log(`Message added (${msg.isUser ? 'user' : 'bot'}):`, added);
    }

    console.log('\n=== Test 4: Update Lead Profile ===');
    
    // Test updating lead profile
    const profileUpdate = {
      name: 'John Doe',
      conversationSummary: 'Customer interested in services',
      topics: ['services', 'pricing'],
      interests: ['consultation'],
      leadStatus: 'engaged' as const,
      businessInquiries: [
        { inquiry: 'Service pricing', timestamp: new Date().toISOString() }
      ]
    };

    const profileUpdated = await conversationStateService.updateLeadProfile(testUserId, profileUpdate);
    console.log('Lead profile updated:', profileUpdated);

    console.log('\n=== Test 5: Get Conversation State ===');
    
    // Test retrieving conversation state
    const retrievedState = await conversationStateService.getConversationState(testUserId);
    if (retrievedState) {
      console.log('Retrieved conversation state:', {
        userId: retrievedState.userId,
        currentMode: retrievedState.currentMode,
        contextLength: retrievedState.context.length,
        leadName: retrievedState.leadProfile?.name,
        leadStatus: retrievedState.leadProfile?.leadStatus,
        topics: retrievedState.leadProfile?.topics
      });
    } else {
      console.log('No conversation state found');
    }

    console.log('\n=== Test 6: Get Conversation Statistics ===');
    
    // Test getting conversation statistics
    const stats = await conversationStateService.getConversationStats(testUserId);
    console.log('Conversation statistics:', {
      messageCount: stats.messageCount,
      conversationAge: `${stats.conversationAge.toFixed(2)} hours`,
      lastActivity: stats.lastActivity?.toISOString()
    });

    console.log('\n=== Test 7: State Transitions ===');
    
    // Test state transitions
    console.log('Testing state transitions...');
    
    // Simulate conversation progression
    const stateTransitions = [
      { status: 'new', description: 'Initial contact' },
      { status: 'engaged', description: 'Active conversation' },
      { status: 'qualified', description: 'Showed interest in services' },
      { status: 'high_priority', description: 'Requested callback' }
    ];

    for (const transition of stateTransitions) {
      const updated = await conversationStateService.updateLeadProfile(testUserId, {
        leadStatus: transition.status as any,
        conversationSummary: transition.description
      });
      console.log(`Status updated to ${transition.status}:`, updated);
    }

    console.log('\n=== Test 8: Context Management ===');
    
    // Test context trimming by adding many messages
    console.log('Adding multiple messages to test context trimming...');
    
    for (let i = 0; i < 25; i++) {
      await conversationStateService.addMessageToContext(
        testUserId, 
        `Test message ${i + 1}`, 
        i % 2 === 0
      );
    }

    const finalState = await conversationStateService.getConversationState(testUserId);
    console.log('Final context length after trimming:', finalState?.context.length);
    console.log('Context should be trimmed to max 20 messages');

    console.log('\n=== Conversation State Tests Complete ===');
    
  } catch (error) {
    console.error('Test error:', error);
  }
}

// Run tests
runTests().catch(console.error);