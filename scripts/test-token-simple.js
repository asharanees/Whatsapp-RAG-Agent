#!/usr/bin/env node

/**
 * Simple Token Test - Basic validation
 */

const https = require('https');
require('dotenv').config();

const ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;

console.log('🔍 Simple Token Validation Test');
console.log('=' .repeat(40));
console.log(`🔑 Token: ${ACCESS_TOKEN ? ACCESS_TOKEN.substring(0, 30) + '...' : 'NOT FOUND'}`);
console.log('');

// Test with the most basic endpoint - just validate the token exists
function testTokenBasic() {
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
        console.log('✅ Token is VALID');
        try {
          const parsed = JSON.parse(data);
          console.log(`📋 App ID: ${parsed.id}`);
          console.log(`📋 App Name: ${parsed.name || 'N/A'}`);
        } catch (e) {
          console.log('📋 Valid response received');
        }
      } else if (res.statusCode === 400) {
        try {
          const error = JSON.parse(data);
          if (error.error?.code === 190) {
            console.log('❌ Token is EXPIRED or INVALID');
            console.log(`📋 Error: ${error.error.message}`);
            console.log('');
            console.log('💡 This appears to be a temporary token that has expired.');
            console.log('💡 You need to generate a new permanent token.');
          } else {
            console.log('❌ Other authentication error');
            console.log(`📋 Error: ${error.error?.message || 'Unknown'}`);
          }
        } catch (e) {
          console.log('❌ Unknown error format');
        }
      } else {
        console.log('❌ Unexpected response');
      }
    });
  });

  req.on('error', (error) => {
    console.error('❌ Network Error:', error.message);
  });

  req.end();
}

if (!ACCESS_TOKEN) {
  console.log('❌ No access token found in .env file');
  process.exit(1);
}

testTokenBasic();