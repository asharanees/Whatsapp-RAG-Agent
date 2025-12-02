#!/usr/bin/env node

/**
 * Test script to simulate WhatsApp messages and test lead capture flow
 */

const https = require('https');

const WEBHOOK_URL = 'https://ozkzs0fmtf.execute-api.us-east-1.amazonaws.com/dev/webhook';
const TEST_PHONE = '+1555123456';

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
        'X-Hub-Signature-256': 'sha256=test-signature' // This will be ignored due to our debug change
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

// Test lead capture flow
async function testLeadCaptureFlow() {
  console.log('🧪 Testing Lead Capture Flow\n');

  try {
    // Test 1: New user greeting
    console.log('Test 1: New user greeting');
    await sendWebhookMessage('Hello');
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Test 2: User provides name
    console.log('\nTest 2: User provides name');
    await sendWebhookMessage('My name is John Smith');
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Test 3: User asks a question (should go to RAG)
    console.log('\nTest 3: User asks a question');
    await sendWebhookMessage('What services do you offer?');
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Test 4: Another question to see if still in lead capture
    console.log('\nTest 4: Another question');
    await sendWebhookMessage('How much does it cost?');
    await new Promise(resolve => setTimeout(resolve, 2000));

    console.log('\n✅ Test sequence completed');
    console.log('Check the Lambda logs to see the processing flow');

  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

// Run the test
if (require.main === module) {
  testLeadCaptureFlow();
}

module.exports = { sendWebhookMessage, testLeadCaptureFlow };