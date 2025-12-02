#!/usr/bin/env node

/**
 * Generate App Access Token for WhatsApp
 * This creates a permanent token using App ID and App Secret
 */

const https = require('https');
require('dotenv').config();

// Your WhatsApp Business API App ID
const APP_ID = '1694864424806685';
const appSecret = process.env.WHATSAPP_APP_SECRET;

console.log('🔑 WhatsApp App Token Generator');
console.log('=' .repeat(50));
console.log(`📱 App ID: ${APP_ID}`);
console.log(`🔐 App Secret: ${appSecret ? appSecret.substring(0, 8) + '...' : 'NOT FOUND'}`);
console.log('');

if (!appSecret) {
  console.log('❌ WHATSAPP_APP_SECRET not found in .env file');
  process.exit(1);
}

async function generateAppToken() {
  console.log('🔄 Generating app access token...');
  
  const tokenUrl = `/oauth/access_token?client_id=${APP_ID}&client_secret=${appSecret}&grant_type=client_credentials`;
  
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'graph.facebook.com',
      port: 443,
      path: tokenUrl,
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
        console.log(`Status: ${res.statusCode}`);
        
        if (res.statusCode === 200) {
          try {
            const result = JSON.parse(data);
            console.log('✅ App token generated successfully!');
            console.log('');
            console.log('🔑 Your permanent access token:');
            console.log(result.access_token);
            console.log('');
            console.log('📝 Update your .env file:');
            console.log(`WHATSAPP_ACCESS_TOKEN=${result.access_token}`);
            console.log('');
            console.log('⚠️  Note: This is an app-level token. It should not expire.');
            resolve(result.access_token);
          } catch (e) {
            console.log('❌ Error parsing response:', data);
            reject(e);
          }
        } else {
          console.log('❌ Failed to generate token');
          console.log('Response:', data);
          reject(new Error('Token generation failed'));
        }
      });
    });

    req.on('error', (error) => {
      console.error('❌ Network error:', error.message);
      reject(error);
    });

    req.end();
  });
}

// Generate the token
generateAppToken().catch(console.error);