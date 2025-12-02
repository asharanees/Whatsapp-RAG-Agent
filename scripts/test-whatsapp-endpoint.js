#!/usr/bin/env node

/**
 * Test Token with WhatsApp-specific endpoint
 */

const https = require('https');

// Use the new token directly
const ACCESS_TOKEN = '1694864424806685|YgtbwNOVpb1XLpLfZsMU6llYigI';
const PHONE_NUMBER_ID = '808991932304827';

console.log('🔍 Testing Token with WhatsApp Endpoint');
console.log('=' .repeat(45));
console.log(`🔑 Token: ${ACCESS_TOKEN}`);
console.log(`📱 Phone ID: ${PHONE_NUMBER_ID}`);
console.log('');

// Test with WhatsApp Business API endpoint
function testWhatsAppEndpoint() {
  const options = {
    hostname: 'graph.facebook.com',
    port: 443,
    path: `/v18.0/${PHONE_NUMBER_ID}?access_token=${ACCESS_TOKEN}`,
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
        console.log('🎉 WHATSAPP TOKEN IS VALID AND WORKING!');
        try {
          const parsed = JSON.parse(data);
          console.log(`📋 Phone Number ID: ${parsed.id}`);
          console.log(`📋 Display Phone: ${parsed.display_phone_number || 'N/A'}`);
          console.log(`📋 Verified Name: ${parsed.verified_name || 'N/A'}`);
          console.log('');
          console.log('✅ Your permanent WhatsApp token is working perfectly!');
          console.log('💡 You can now switch off mock mode and use real WhatsApp.');
        } catch (e) {
          console.log('📋 Valid WhatsApp response received');
        }
      } else if (res.statusCode === 400) {
        try {
          const error = JSON.parse(data);
          if (error.error?.code === 190) {
            console.log('❌ Token is expired or invalid');
          } else if (error.error?.code === 2500) {
            console.log('⚠️  Token format issue - trying different approach');
          } else {
            console.log(`❌ WhatsApp API Error (${error.error?.code}): ${error.error?.message}`);
          }
        } catch (e) {
          console.log('❌ Unknown error format');
        }
      } else {
        console.log(`❌ Unexpected status code: ${res.statusCode}`);
      }
    });
  });

  req.on('error', (error) => {
    console.error('❌ Network Error:', error.message);
  });

  req.end();
}

testWhatsAppEndpoint();