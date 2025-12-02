#!/usr/bin/env node

/**
 * Test Current Token from .env file
 */

const https = require('https');
require('dotenv').config();

const ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;
const PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;

console.log('🔍 Testing Current Token from .env');
console.log('=' .repeat(45));
console.log(`🔑 Token Preview: ${ACCESS_TOKEN ? ACCESS_TOKEN.substring(0, 30) + '...' : 'NOT FOUND'}`);
console.log(`📱 Phone ID: ${PHONE_NUMBER_ID}`);
console.log('');

if (!ACCESS_TOKEN || !PHONE_NUMBER_ID) {
  console.log('❌ Missing token or phone number ID in .env file');
  process.exit(1);
}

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
          console.log(`📋 Quality Rating: ${parsed.quality_rating || 'N/A'}`);
          console.log('');
          console.log('✅ Your WhatsApp token is working perfectly!');
          console.log('💡 You can now switch off mock mode and use real WhatsApp.');
          console.log('');
          console.log('🚀 Next steps:');
          console.log('1. Set USE_MOCK_WHATSAPP=false in .env');
          console.log('2. Set MOCK_WHATSAPP_RESPONSES=false in .env');
          console.log('3. Redeploy: npm run deploy');
          console.log('4. Test with real WhatsApp messages!');
        } catch (e) {
          console.log('📋 Valid WhatsApp response received');
        }
      } else if (res.statusCode === 400) {
        try {
          const error = JSON.parse(data);
          if (error.error?.code === 190) {
            console.log('❌ Token is expired or invalid');
            console.log('💡 You need to generate a new token from Meta Developer Console');
          } else if (error.error?.code === 102) {
            console.log('❌ Wrong token type - need System User token');
            console.log('💡 Generate System User token with whatsapp_business_messaging permission');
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