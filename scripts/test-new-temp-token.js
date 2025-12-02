#!/usr/bin/env node

/**
 * Test New Temporary Token Directly
 */

const https = require('https');

// Use the new temporary token directly from your .env file
const ACCESS_TOKEN = 'EAAVctMoFnWQBQEqDxKU7iqQZB8iTbySgEMZBoNuxL2ImULuOSeNPSUUG31rw5VayjvCFf8H47hjubQ4tnMPQzrUsqZAPKGWozVry1ipIBCNVyf9ZB1FNc5yEOyuBG3mZAmq0ZBgpA8ZAwmsV487zk0rCUuYTWIFBZCEyiQZCSCXRxE6QgReNq3K4tHUQZCn7m0lf0AmxIijFczZCHZCLToGJ8WzZAysLSp05OZBui7OIe3Cll5ZA8oBA3E8x4jL6ZCcACO7ZBEdn8z3u2eTpYK9qTSlO0OiZCWfAZDZD';
const PHONE_NUMBER_ID = '808991932304827';

console.log('🔍 Testing New Temporary Token');
console.log('=' .repeat(45));
console.log(`🔑 Token Preview: ${ACCESS_TOKEN.substring(0, 30)}...`);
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