#!/usr/bin/env node

/**
 * Test New Permanent Token
 */

const https = require('https');
require('dotenv').config();

const ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;

console.log('🔍 Testing New Permanent Token');
console.log('=' .repeat(40));
console.log(`🔑 Token: ${ACCESS_TOKEN}`);
console.log('');

if (!ACCESS_TOKEN) {
  console.log('❌ No access token found in .env file');
  process.exit(1);
}

// Test with the most basic endpoint
function testToken() {
  const options = {
    hostname: 'graph.facebook.com',
    port: 443,
    path: `/v18.0/me?access_token=${ACCESS_TOKEN}`,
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
      console.log(`Status Code: ${res.statusCode}`);
      console.log(`Response: ${data}`);
      console.log('');
      
      if (res.statusCode === 200) {
        console.log('✅ Token is VALID and WORKING!');
        try {
          const parsed = JSON.parse(data);
          console.log(`📋 App ID: ${parsed.id}`);
          console.log(`📋 App Name: ${parsed.name || 'N/A'}`);
        } catch (e) {
          console.log('📋 Valid response received');
        }
      } else {
        console.log('❌ Token test failed');
        try {
          const error = JSON.parse(data);
          console.log(`📋 Error: ${error.error?.message || 'Unknown'}`);
        } catch (e) {
          console.log('📋 Unknown error format');
        }
      }
    });
  });

  req.on('error', (error) => {
    console.error('❌ Network Error:', error.message);
  });

  req.end();
}

testToken();