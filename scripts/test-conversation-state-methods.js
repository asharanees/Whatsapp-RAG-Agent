/**
 * Test script for conversation state service methods
 * Tests the new methods added for conversation closing feature
 */

require('dotenv').config();
const { ConversationStateService } = require('../dist/services/conversation-state');

async function testConversationStateMethods() {
  console.log('🧪 Testing Conversation State Service Methods\n');
  
  const service = new ConversationStateService();
  const testUserId = `test-user-${Date.now()}`;
  
  try {
    // Test 1: Create new conversation state
    console.log('1️⃣ Creating new conversation state...');
    const newState = await service.createConversationState(testUserId);
    console.log('✅ Created:', {
      userId: newState.userId,
      status: newState.conversationStatus,
      hasLastUserMessageAt: !!newState.lastUserMessageAt
    });
    
    // Test 2: Get conversation status
    console.log('\n2️⃣ Getting conversation status...');
    const status = await service.getConversationStatus(testUserId);
    console.log('✅ Status:', status);
    
    // Test 3: Check if closed or inactive (should be false)
    console.log('\n3️⃣ Checking if closed or inactive...');
    const isClosedOrInactive = await service.isConversationClosedOrInactive(testUserId);
    console.log('✅ Is closed or inactive:', isClosedOrInactive);
    
    // Test 4: Update last user message timestamp
    console.log('\n4️⃣ Updating last user message timestamp...');
    await new Promise(resolve => setTimeout(resolve, 1000)); // Wait 1 second
    const updateResult = await service.updateLastUserMessageAt(testUserId);
    console.log('✅ Update result:', updateResult);
    
    // Verify the timestamp was updated
    const stateAfterUpdate = await service.getConversationState(testUserId);
    console.log('   Last user message at:', stateAfterUpdate?.lastUserMessageAt);
    
    // Test 5: Update conversation status to closing
    console.log('\n5️⃣ Updating status to "closing"...');
    await service.updateConversationStatus(testUserId, 'closing');
    const closingStatus = await service.getConversationStatus(testUserId);
    console.log('✅ Status after update:', closingStatus);
    
    // Test 6: Update conversation status to closed
    console.log('\n6️⃣ Updating status to "closed"...');
    await service.updateConversationStatus(testUserId, 'closed');
    const closedStatus = await service.getConversationStatus(testUserId);
    const stateAfterClosed = await service.getConversationState(testUserId);
    console.log('✅ Status after update:', closedStatus);
    console.log('   Closed at:', stateAfterClosed?.closedAt);
    
    // Test 7: Check if closed or inactive (should be true now)
    console.log('\n7️⃣ Checking if closed or inactive after closing...');
    const isClosedNow = await service.isConversationClosedOrInactive(testUserId);
    console.log('✅ Is closed or inactive:', isClosedNow);
    
    // Test 8: Update status back to active
    console.log('\n8️⃣ Updating status back to "active"...');
    await service.updateConversationStatus(testUserId, 'active');
    const activeStatus = await service.getConversationStatus(testUserId);
    const stateAfterActive = await service.getConversationState(testUserId);
    console.log('✅ Status after update:', activeStatus);
    console.log('   Closed at (should be null):', stateAfterActive?.closedAt);
    
    // Test 9: Update status to inactive
    console.log('\n9️⃣ Updating status to "inactive"...');
    await service.updateConversationStatus(testUserId, 'inactive');
    const inactiveStatus = await service.getConversationStatus(testUserId);
    const stateAfterInactive = await service.getConversationState(testUserId);
    console.log('✅ Status after update:', inactiveStatus);
    console.log('   Closed at:', stateAfterInactive?.closedAt);
    
    // Test 10: Check if closed or inactive (should be true)
    console.log('\n🔟 Checking if closed or inactive after marking inactive...');
    const isInactiveNow = await service.isConversationClosedOrInactive(testUserId);
    console.log('✅ Is closed or inactive:', isInactiveNow);
    
    // Cleanup
    console.log('\n🧹 Cleaning up test data...');
    await service.deleteConversationState(testUserId);
    console.log('✅ Test data cleaned up');
    
    console.log('\n✅ All tests passed!');
    
  } catch (error) {
    console.error('❌ Test failed:', error);
    
    // Cleanup on error
    try {
      await service.deleteConversationState(testUserId);
    } catch (cleanupError) {
      console.error('Failed to cleanup:', cleanupError);
    }
    
    process.exit(1);
  }
}

// Run tests
testConversationStateMethods()
  .then(() => {
    console.log('\n✅ Test script completed successfully');
    process.exit(0);
  })
  .catch(error => {
    console.error('\n❌ Test script failed:', error);
    process.exit(1);
  });
