#!/usr/bin/env node

/**
 * Generate Permanent WhatsApp Access Token
 * This script helps generate a permanent token using App ID and App Secret
 */

const https = require('https');

// You'll need to get these from your Meta Developer Console
const APP_ID = 'YOUR_APP_ID'; // Replace with your actual App ID
const APP_SECRET = 'YOUR_APP_SECRET'; // Replace with your actual App Secret

async function generatePermanentToken() {
  console.log('🔑 WhatsApp Permanent Token Generator');
  console.log('=' .repeat(50));
  
  if (APP_ID === 'YOUR_APP_ID' || APP_SECRET === 'YOUR_APP_SECRET') {
    console.log('❌ Please update APP_ID and APP_SECRET in this script first');
    console.log('\n📋 To get these values:');
    console.log('1. Go to https://developers.facebook.com/');
    console.log('2. Select your WhatsApp Business API app');
    console.log('3. Go to Settings > Basic');
    console.log('4. Copy App ID and App Secret');
    console.log('5. Update this script and run again');
    return;
  }

  try {
    // Generate app access token
    const tokenUrl = `https://graph.facebook.com/oauth/access_token?client_id=${APP_ID}&client_secret=${APP_SECRET}&grant_type=client_credentials`;
    
    console.log('📡 Generating app access token...');
    
    const response = await makeRequest(tokenUrl);
    const data = JSON.parse(response);
    
    if (data.access_token) {
      console.log('✅ App Access Token Generated Successfully!');
      console.log('\n🔑 Your Permanent Access Token:');
      console.log(data.access_token);
      console.log('\n📝 Update your .env file with this token:');
      console.log(`WHATSAPP_ACCESS_TOKEN=${data.access_token}`);
      console.log('\n⚠️  Note: This is an app-level token. For production, consider using System User tokens.');
    } else {
      console.log('❌ Failed to generate token:', data);
    }
    
  } catch (error) {
    console.error('❌ Error generating token:', error.message);
  }
}

function makeRequest(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

// Run the generator
if (require.main === module) {
  generatePermanentToken();
}

module.exports = { generatePermanentToken };