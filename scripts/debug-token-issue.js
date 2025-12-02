#!/usr/bin/env node

/**
 * Debug Token Issue - Try different approaches
 */

const https = require('https');
require('dotenv').config();

const ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;
const PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;

console.log('🔍 Debug Token Issue');
console.log('=' .repeat(50));
console.log(`🔑 Token (first 50 chars): ${ACCESS_TOKEN ? ACCESS_TOKEN.substring(0, 50) + '...' : 'NOT FOUND'}`);
console.log(`📱 Phone Number ID: ${PHONE_NUMBER_ID}`);
console.log('');

// Test 1: Try with debug endpoint
async function testDebugToken() {
  console.log('1️⃣ Testing with debug_token endpoint...');
  
  return new Promise((resolve) => {
    const options = {
      hostname: 'graph.facebook.com',
      port: 443,
      path: `/debug_token?input_token=${ACCESS_TOKEN}&access_token=${ACCESS_TOKEN}`,
      method: 'GET',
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
        console.log(`   Response: ${data}`);
        console.log('');
        resolve(res.statusCode === 200);
      });
    });

    req.on('error', (error) => {
      console.log(`   ❌ Error: ${error.message}`);
      console.log('');
      resolve(false);
    });

    req.end();
  });
}

// Test 2: Try with WhatsApp Business Account endpoint
async function testWhatsAppAccount() {
  console.log('2️⃣ Testing WhatsApp Business Account endpoint...');
  
  return new Promise((resolve) => {
    const options = {
      hostname: 'graph.facebook.com',
      port: 443,
      path: `/v18.0/${PHONE_NUMBER_ID}?fields=id,name,display_phone_number&access_token=${ACCESS_TOKEN}`,
      method: 'GET',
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
        console.log(`   Response: ${data}`);
        console.log('');
        resolve(res.statusCode === 200);
      });
    });

    req.on('error', (error) => {
      console.log(`   ❌ Error: ${error.message}`);
      console.log('');
      resolve(false);
    });

    req.end();
  });
}

// Test 3: Try a simple GET to see what app this token belongs to
async function testAppInfo() {
  console.log('3️⃣ Testing app info...');
  
  return new Promise((resolve) => {
    const options = {
      hostname: 'graph.facebook.com',
      port: 443,
      path: `/v18.0/app?access_token=${ACCESS_TOKEN}`,
      method: 'GET',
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
        console.log(`   Response: ${data}`);
        console.log('');
        resolve(res.statusCode === 200);
      });
    });

    req.on('error', (error) => {
      console.log(`   ❌ Error: ${error.message}`);
      console.log('');
      resolve(false);
    });

    req.end();
  });
}

async function runDebugTests() {
  if (!ACCESS_TOKEN) {
    console.log('❌ No access token found');
    return;
  }

  const results = [];
  
  results.push(await testDebugToken());
  results.push(await testWhatsAppAccount());
  results.push(await testAppInfo());
  
  const successCount = results.filter(r => r).length;
  
  console.log('📊 Debug Results:');
  console.log(`   ✅ Passed: ${successCount}/3`);
  console.log(`   ❌ Failed: ${3 - successCount}/3`);
  
  if (successCount === 0) {
    console.log('');
    console.log('🤔 Possible issues:');
    console.log('   1. Token might be for a different app');
    console.log('   2. Token might not have the right permissions');
    console.log('   3. There might be a delay in token activation');
    console.log('   4. The token might be cached as expired');
    console.log('');
    console.log('💡 Try:');
    console.log('   1. Wait 5-10 minutes and test again');
    console.log('   2. Generate a completely new token');
    console.log('   3. Check if the token is for the correct app');
  }
}

runDebugTests().catch(console.error);