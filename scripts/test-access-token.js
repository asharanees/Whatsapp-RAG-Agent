const https = require('https');
require('dotenv').config();

// Read from .env file
const ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;
const PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;

function testAccessToken(token) {
  const options = {
    hostname: 'graph.facebook.com',
    port: 443,
    path: `/v18.0/${PHONE_NUMBER_ID}?access_token=${token}`,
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
      console.log('Status Code:', res.statusCode);
      console.log('Response:', data);
      
      if (res.statusCode === 200) {
        console.log('✅ Access token is VALID');
      } else {
        console.log('❌ Access token is INVALID or EXPIRED');
      }
    });
  });

  req.on('error', (error) => {
    console.error('Error:', error);
  });

  req.end();
}

console.log('Testing access token...');
console.log('Token preview:', ACCESS_TOKEN.substring(0, 20) + '...');
testAccessToken(ACCESS_TOKEN);