#!/usr/bin/env node
/**
 * Test RAG Query System
 * Tests if the agent is properly querying the knowledge base
 */

require('dotenv').config();

async function testRAGQuery() {
  console.log('🔍 Testing RAG Query System');
  console.log('=' .repeat(50));
  
  try {
    // Import the RAG service
    const { bedrockRAGService } = await import('../dist/services/bedrock-rag.js');
    const { conversationStateService } = await import('../dist/services/conversation-state.js');
    
    const testUserId = `rag-test-${Date.now()}`;
    
    console.log('\n📝 Step 1: Create test conversation state with name');
    
    // Create conversation state with a name (to bypass lead capture)
    await conversationStateService.createConversationState(testUserId);
    await conversationStateService.initializeLeadProfile(testUserId, testUserId);
    await conversationStateService.updateLeadProfile(testUserId, {
      name: 'Test User',
      leadStatus: 'engaged'
    });
    
    const conversationState = await conversationStateService.getConversationState(testUserId);
    console.log('Conversation state created:', {
      hasLeadProfile: !!conversationState?.leadProfile,
      hasName: !!conversationState?.leadProfile?.name,
      name: conversationState?.leadProfile?.name
    });
    
    console.log('\n📝 Step 2: Test direct RAG query');
    
    const testQueries = [
      'What services do you offer?',
      'Tell me about your shutters',
      'What are your prices?',
      'Do you install blinds?',
      'What areas do you cover?'
    ];
    
    for (const query of testQueries) {
      console.log(`\n🔍 Testing query: "${query}"`);
      
      try {
        const ragResponse = await bedrockRAGService.queryKnowledgeBase(
          query,
          conversationState,
          'Test User'
        );
        
        console.log('✅ RAG Response received:', {
          confidence: ragResponse.confidence,
          sourcesCount: ragResponse.sources.length,
          suggestHandover: ragResponse.suggestHumanHandover,
          responseLength: ragResponse.answer.length,
          answerPreview: ragResponse.answer.substring(0, 100) + '...'
        });
        
        if (ragResponse.sources.length > 0) {
          console.log('📚 Sources found:', ragResponse.sources.map(s => s.title || 'Untitled'));
        } else {
          console.log('⚠️  No sources found in knowledge base');
        }
        
      } catch (error) {
        console.error('❌ RAG query failed:', error.message);
      }
    }
    
    console.log('\n📝 Step 3: Test complete message processing flow');
    
    const { MessageProcessor } = await import('../dist/services/message-processor.js');
    
    const testMessage = {
      from: testUserId,
      text: 'What types of shutters do you have?',
      timestamp: Date.now(),
      messageId: `test-msg-${Date.now()}`,
      type: 'text'
    };
    
    console.log(`\n🔄 Processing complete message: "${testMessage.text}"`);
    
    const success = await MessageProcessor.processMessage(testMessage);
    
    console.log('Message processing result:', success ? '✅ Success' : '❌ Failed');
    
    // Check final conversation state
    const finalState = await conversationStateService.getConversationState(testUserId);
    console.log('Final conversation state:', {
      contextLength: finalState?.context?.length || 0,
      hasName: !!finalState?.leadProfile?.name,
      leadStatus: finalState?.leadProfile?.leadStatus
    });
    
    console.log('\n📝 Step 4: Test Bedrock permissions');
    
    // Test if we can access Bedrock directly
    try {
      const { BedrockRuntimeClient, InvokeModelCommand } = await import('@aws-sdk/client-bedrock-runtime');
      
      const client = new BedrockRuntimeClient({ region: 'us-east-1' });
      
      const testPayload = {
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: 100,
        messages: [
          {
            role: "user",
            content: "Hello, this is a test. Please respond with 'Bedrock is working'."
          }
        ]
      };
      
      const command = new InvokeModelCommand({
        modelId: 'anthropic.claude-3-haiku-20240307-v1:0',
        body: JSON.stringify(testPayload),
        contentType: 'application/json'
      });
      
      const response = await client.send(command);
      const responseBody = JSON.parse(new TextDecoder().decode(response.body));
      
      console.log('✅ Bedrock direct access working:', {
        responsePreview: responseBody.content[0].text.substring(0, 50) + '...'
      });
      
    } catch (error) {
      console.error('❌ Bedrock direct access failed:', error.message);
    }
    
    console.log('\n✅ RAG system test completed!');
    
    // Cleanup
    await conversationStateService.deleteConversationState(testUserId);
    console.log('🧹 Test data cleaned up');
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
    console.error('Stack:', error.stack);
  }
}

// Run the test
testRAGQuery();