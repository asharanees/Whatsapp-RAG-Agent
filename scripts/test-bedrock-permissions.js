#!/usr/bin/env node

/**
 * Test script to verify Bedrock permissions are working
 */

const { 
  BedrockAgentRuntimeClient, 
  RetrieveAndGenerateCommand 
} = require('@aws-sdk/client-bedrock-agent-runtime');

// Load environment variables
require('dotenv').config();

const KNOWLEDGE_BASE_ID = process.env.BEDROCK_KNOWLEDGE_BASE_ID;
const MODEL_ID = process.env.BEDROCK_MODEL_ID;
const REGION = 'us-east-1';

async function testBedrockPermissions() {
  console.log('🧪 Testing Bedrock Agent Runtime Permissions\n');
  
  if (!KNOWLEDGE_BASE_ID || !MODEL_ID) {
    console.error('❌ Missing environment variables:');
    console.error('   BEDROCK_KNOWLEDGE_BASE_ID:', KNOWLEDGE_BASE_ID || 'NOT SET');
    console.error('   BEDROCK_MODEL_ID:', MODEL_ID || 'NOT SET');
    return;
  }

  console.log('📋 Configuration:');
  console.log('   Knowledge Base ID:', KNOWLEDGE_BASE_ID);
  console.log('   Model ID:', MODEL_ID);
  console.log('   Region:', REGION);
  console.log('');

  try {
    // Initialize Bedrock Agent Runtime client
    const client = new BedrockAgentRuntimeClient({
      region: REGION
    });

    console.log('🔍 Testing RetrieveAndGenerate permission...');

    // Test query
    const testQuery = "What services do you offer?";
    
    const input = {
      input: {
        text: testQuery
      },
      retrieveAndGenerateConfiguration: {
        type: 'KNOWLEDGE_BASE',
        knowledgeBaseConfiguration: {
          knowledgeBaseId: KNOWLEDGE_BASE_ID,
          modelArn: `arn:aws:bedrock:${REGION}::foundation-model/${MODEL_ID}`,
          retrievalConfiguration: {
            vectorSearchConfiguration: {
              numberOfResults: 3
            }
          }
        }
      }
    };

    const command = new RetrieveAndGenerateCommand(input);
    const response = await client.send(command);

    console.log('✅ SUCCESS! Bedrock permissions are working correctly');
    console.log('📝 Response preview:', response.output?.text?.substring(0, 200) + '...');
    console.log('📊 Citations found:', response.citations?.length || 0);
    
  } catch (error) {
    console.error('❌ FAILED! Bedrock permission test failed:');
    console.error('   Error:', error.message);
    
    if (error.message.includes('not authorized')) {
      console.error('\n🔧 Possible solutions:');
      console.error('   1. Check IAM permissions in serverless.yml');
      console.error('   2. Ensure bedrock-agent-runtime:RetrieveAndGenerate is allowed');
      console.error('   3. Verify the knowledge base ID is correct');
      console.error('   4. Check if the model ID is valid');
    }
    
    if (error.message.includes('ValidationException')) {
      console.error('\n🔧 Configuration issue:');
      console.error('   1. Verify BEDROCK_KNOWLEDGE_BASE_ID is correct');
      console.error('   2. Verify BEDROCK_MODEL_ID is correct');
      console.error('   3. Check if knowledge base exists in the region');
    }
  }
}

// Run the test
if (require.main === module) {
  testBedrockPermissions();
}

module.exports = { testBedrockPermissions };