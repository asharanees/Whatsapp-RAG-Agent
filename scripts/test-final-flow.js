#!/usr/bin/env node

/**
 * Final WhatsApp RAG Agent Test - Complete Flow Demonstration
 * Shows the complete working system (except for actual WhatsApp message sending)
 */

const https = require('https');

const WEBHOOK_URL = 'https://uua26ouss2.execute-api.us-east-1.amazonaws.com/dev/webhook';
const TEST_PHONE = '+1555888777'; // Fresh number for clean test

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
        'X-Hub-Signature-256': 'sha256=test-signature'
      }
    };

    const req = https.request(WEBHOOK_URL, options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        console.log(`📤 "${message}" → ${res.statusCode === 200 ? '✅' : '❌'}`);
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

// Test the complete conversation flow
async function testFinalFlow() {
  console.log('🚀 WhatsApp RAG Agent - Final Flow Test');
  console.log('=' .repeat(50));
  console.log('📱 Testing complete conversation flow...\n');

  try {
    // Test 1: New user greeting
    console.log('1️⃣ New User Greeting (Lead Capture)');
    await sendWebhookMessage('Hi there!');
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Test 2: User provides name
    console.log('\n2️⃣ User Provides Name (Lead Capture → RAG Transition)');
    await sendWebhookMessage('My name is Emma Wilson');
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Test 3: Business question
    console.log('\n3️⃣ Business Question (RAG Query)');
    await sendWebhookMessage('What types of shutters do you offer?');
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Test 4: Pricing inquiry
    console.log('\n4️⃣ Pricing Inquiry (RAG Query)');
    await sendWebhookMessage('What are your prices for plantation shutters?');
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Test 5: Appointment request
    console.log('\n5️⃣ Appointment Request (Conversion)');
    await sendWebhookMessage('Can I book a consultation?');
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Test 6: Location question
    console.log('\n6️⃣ Location Question (RAG with Context)');
    await sendWebhookMessage('Do you service Birmingham area?');
    await new Promise(resolve => setTimeout(resolve, 2000));

    console.log('\n🎉 Complete flow test finished!');
    console.log('\n📊 What the logs should show:');
    console.log('   ✅ Lead capture for first message');
    console.log('   ✅ Name extraction and profile update');
    console.log('   ✅ Smooth transition to RAG agent');
    console.log('   ✅ Knowledge base queries with customer context');
    console.log('   ✅ Appointment booking conversion');
    console.log('   ✅ Conversation context maintained throughout');

    console.log('\n🔍 Check logs with:');
    console.log('   aws logs tail /aws/lambda/sunshadesshuttersuk-whatsapp-rag-dev-webhook --since 5m --region us-east-1');

  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

// Run the test
if (require.main === module) {
  testFinalFlow();
}

module.exports = { testFinalFlow };