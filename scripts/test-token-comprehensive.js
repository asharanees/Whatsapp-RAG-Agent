#!/usr/bin/env node

/**
 * Comprehensive WhatsApp Token Test
 * Tests multiple endpoints to verify token validity
 */

const https = require('https');
require('dotenv').config();

const ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;
const PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;

console.log('🔍 Comprehensive WhatsApp Token Test');
console.log('=' .repeat(50));
console.log(`📱 Phone Number ID: ${PHONE_NUMBER_ID}`);
console.log(`🔑 Token Preview: ${ACCESS_TOKEN ? ACCESS_TOKEN.substring(0, 20) + '...' : 'NOT FOUND'}`);
console.log('');

if (!ACCESS_TOKEN || !PHONE_NUMBER_ID) {
  console.log('❌ Missing ACCESS_TOKEN or PHONE_NUMBER_ID in .env file');
  process.exit(1);
}

// Test 1: Phone Number Info
async function testPhoneNumberInfo() {
  console.log('1️⃣ Testing Phone Number Info...');
  return testEndpoint(`/v18.0/${PHONE_NUMBER_ID}`, 'GET');
}

// Test 2: WhatsApp Business Account Info
async function testBusinessAccount() {
  console.log('2️⃣ Testing Business Account Info...');
  return testEndpoint(`/v18.0/me`, 'GET');
}

// Test 3: Message Templates (if any)
async function testMessageTemplates() {
  console.log('3️⃣ Testing Message Templates...');
  return testEndpoint(`/v18.0/${PHONE_NUMBER_ID}/message_templates`, 'GET');
}

function testEndpoint(path, method = 'GET') {
  return new Promise((resolve) => {
    const options = {
      hostname: 'graph.facebook.com',
      port: 443,
      path: `${path}?access_token=${ACCESS_TOKEN}`,
      method: method,
      headers: {
        'Content-Type': 'application/json',
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      
      res.on('data', (chunk) => {
        data += chunk;
      });
      
      res.on('end', () => {
        console.log(`   Status: ${res.statusCode}`);
        
        if (res.statusCode === 200) {
          console.log('   ✅ SUCCESS');
          try {
            const parsed = JSON.parse(data);
            if (parsed.id) console.log(`   📋 ID: ${parsed.id}`);
            if (parsed.name) console.log(`   📋 Name: ${parsed.name}`);
            if (parsed.display_phone_number) console.log(`   📋 Phone: ${parsed.display_phone_number}`);
          } catch (e) {
            console.log('   📋 Response received (valid)');
          }
        } else {
          console.log('   ❌ FAILED');
          try {
            const error = JSON.parse(data);
            console.log(`   📋 Error: ${error.error?.message || 'Unknown error'}`);
          } catch (e) {
            console.log(`   📋 Raw response: ${data.substring(0, 100)}...`);
          }
        }
        console.log('');
        resolve(res.statusCode === 200);
      });
    });

    req.on('error', (error) => {
      console.log(`   ❌ Network Error: ${error.message}`);
      console.log('');
      resolve(false);
    });

    req.end();
  });
}

async function runAllTests() {
  const results = [];
  
  results.push(await testPhoneNumberInfo());
  results.push(await testBusinessAccount());
  results.push(await testMessageTemplates());
  
  const successCount = results.filter(r => r).length;
  
  console.log('📊 Test Results Summary:');
  console.log(`   ✅ Passed: ${successCount}/3`);
  console.log(`   ❌ Failed: ${3 - successCount}/3`);
  
  if (successCount > 0) {
    console.log('\n🎉 Token appears to be VALID for at least some operations!');
    console.log('💡 Some failures might be due to permissions, not token expiry.');
  } else {
    console.log('\n❌ Token appears to be INVALID or EXPIRED');
    console.log('💡 Please check if you need to regenerate the token.');
  }
}

// Run all tests
runAllTests().catch(console.error);