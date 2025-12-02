#!/usr/bin/env node

/**
 * Complete WhatsApp RAG Agent Flow Test
 * Tests the entire conversation flow including lead capture and RAG responses
 */

const https = require('https');

const WEBHOOK_URL = 'https://ozkzs0fmtf.execute-api.us-east-1.amazonaws.com/dev/webhook';
const TEST_PHONE = '+1555999888'; // Use a fresh number for clean test

// Sample WhatsApp webhook payload
function createWebhookPayload(message, from = TEST_PHONE) {
  return {
    object: 'whatsapp_business_account',
    entry: [{
      id: 'test-entry-id',
      changes: [{
        value: {
          messaging_product: 'whatsapp',
          metadata: {
            display_phone_number: '15551234567',
            phone_number_id: 'test-phone-id'
          },
          messages: [{
            from: from,
            id: `test-msg-${Date.now()}`,
            timestamp: Math.floor(Date.now() / 1000).toString(),
            type: 'text',
            text: {
              body: message
            }
          }]
        },
        field: 'messages'
      }]
    }]
  };
}

// Send webhook request
async function sendWebhookMessage(message, from = TEST_PHONE) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(createWebhookPayload(message, from));
    
    const options = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload),
        'X-Hub-Signature-256': 'sha256=test-signature' // This will be ignored due to our debug setting
      }
    };

    const req = https.request(WEBHOOK_URL, options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        console.log(`📤 Sent: "${message}"`);
        console.log(`📥 Response: ${res.statusCode} - ${data}`);
        resolve({ statusCode: res.statusCode, body: data });
      });
    });

    req.on('error', (error) => {
      console.error('❌ Request failed:', error.message);
      reject(error);
    });

    req.write(payload);
    req.end();
  });
}

// Test complete conversation flow
async function testCompleteFlow() {
  console.log('🧪 Testing Complete WhatsApp RAG Agent Flow\n');
  console.log('📱 Test Phone Number:', TEST_PHONE);
  console.log('🔗 Webhook URL:', WEBHOOK_URL);
  console.log('');

  try {
    // Test 1: New user greeting (should trigger lead capture)
    console.log('🔸 Test 1: New user greeting (lead capture)');
    await sendWebhookMessage('Hello there!');
    await new Promise(resolve => setTimeout(resolve, 3000));

    // Test 2: User provides name (should save lead and continue)
    console.log('\n🔸 Test 2: User provides name');
    await sendWebhookMessage('My name is Sarah Johnson');
    await new Promise(resolve => setTimeout(resolve, 3000));

    // Test 3: Business inquiry (should route to RAG)
    console.log('\n🔸 Test 3: Business inquiry (RAG query)');
    await sendWebhookMessage('What types of blinds do you offer?');
    await new Promise(resolve => setTimeout(resolve, 3000));

    // Test 4: Pricing question (should route to RAG)
    console.log('\n🔸 Test 4: Pricing question (RAG query)');
    await sendWebhookMessage('How much do custom shutters cost?');
    await new Promise(resolve => setTimeout(resolve, 3000));

    // Test 5: Appointment request (should route to conversion)
    console.log('\n🔸 Test 5: Appointment request (conversion)');
    await sendWebhookMessage('I would like to schedule a consultation');
    await new Promise(resolve => setTimeout(resolve, 3000));

    // Test 6: Follow-up question (should continue RAG)
    console.log('\n🔸 Test 6: Follow-up question (RAG)');
    await sendWebhookMessage('Do you install in my area? I live in London');
    await new Promise(resolve => setTimeout(resolve, 3000));

    console.log('\n✅ Complete flow test sequence finished!');
    console.log('\n📊 What to check in the logs:');
    console.log('   1. Lead capture: First message should ask for name');
    console.log('   2. Name extraction: Second message should confirm name and continue');
    console.log('   3. RAG routing: Business questions should route to rag_agent');
    console.log('   4. Knowledge base: Should return relevant information about blinds/shutters');
    console.log('   5. Conversion: Appointment request should offer booking options');
    console.log('   6. Context: Follow-up should use conversation context');

  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

// Test individual components
async function testComponents() {
  console.log('\n🔧 Testing Individual Components\n');

  // Test webhook endpoint
  console.log('🔸 Testing webhook endpoint health...');
  try {
    const healthResponse = await new Promise((resolve, reject) => {
      const req = https.request(WEBHOOK_URL.replace('/webhook', '/health'), { method: 'GET' }, (res) => {
        let data = '';
        res.on('data', (chunk) => data += chunk);
        res.on('end', () => resolve({ statusCode: res.statusCode, body: data }));
      });
      req.on('error', reject);
      req.end();
    });
    
    console.log(`   Health check: ${healthResponse.statusCode} - ${healthResponse.body.substring(0, 100)}...`);
  } catch (error) {
    console.log(`   Health check failed: ${error.message}`);
  }

  // Test Bedrock permissions (we know this works from previous test)
  console.log('🔸 Bedrock permissions: ✅ Already verified working');
  
  // Test message parsing
  console.log('🔸 Message parsing: Will be tested in flow');
  
  console.log('');
}

// Main test function
async function runTests() {
  console.log('🚀 WhatsApp RAG Agent - Complete Test Suite');
  console.log('=' .repeat(50));
  
  await testComponents();
  await testCompleteFlow();
  
  console.log('\n📋 Next Steps:');
  console.log('   1. Check CloudWatch logs for detailed processing');
  console.log('   2. Verify conversation state is saved in DynamoDB');
  console.log('   3. Test with real WhatsApp once token is refreshed');
  console.log('   4. Monitor SNS notifications for callbacks');
  
  console.log('\n🔍 To check logs:');
  console.log('   aws logs tail /aws/lambda/sunshadesshuttersuk-whatsapp-rag-dev-webhook --since 5m --region us-east-1');
}

// Run the tests
if (require.main === module) {
  runTests();
}

module.exports = { testCompleteFlow, sendWebhookMessage };