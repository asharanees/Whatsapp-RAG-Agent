#!/usr/bin/env node

/**
 * Test Token Directly (no .env caching)
 */

const https = require('https');

// Use the new token directly
const ACCESS_TOKEN = '1694864424806685|YgtbwNOVpb1XLpLfZsMU6llYigI';

console.log('🔍 Testing New Token Directly');
console.log('=' .repeat(40));
console.log(`🔑 Token: ${ACCESS_TOKEN}`);
console.log('');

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
        console.log('🎉 TOKEN IS VALID AND WORKING!');
        try {
          const parsed = JSON.parse(data);
          console.log(`📋 App ID: ${parsed.id}`);
          console.log(`📋 App Name: ${parsed.name || 'N/A'}`);
          console.log('');
          console.log('✅ Your permanent token is working perfectly!');
          console.log('💡 You can now switch off mock mode and use real WhatsApp.');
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