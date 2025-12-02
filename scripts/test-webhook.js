#!/usr/bin/env node

/**
 * Standalone webhook test script
 * Run this to test webhook functionality without deployment
 */

const { execSync } = require('child_process');
const path = require('path');

// Set test environment variables
process.env.BUSINESS_NAME = 'test-business';
process.env.BEDROCK_MODEL_ID = 'test-model';
process.env.BEDROCK_KNOWLEDGE_BASE_ID = 'test-kb';
process.env.WHATSAPP_ACCESS_TOKEN = 'test-access-token';
process.env.WHATSAPP_VERIFY_TOKEN = 'test-verify-token';
process.env.WHATSAPP_PHONE_NUMBER_ID = 'test-phone-id';
process.env.AGENT_EMAIL = 'test@example.com';

console.log('🔧 Building TypeScript...');
try {
  execSync('npm run build', { stdio: 'inherit' });
} catch (error) {
  console.error('❌ Build failed:', error.message);
  process.exit(1);
}

console.log('\n🧪 Running webhook tests...');
try {
  execSync('node dist/test/webhook-test.js', { 
    stdio: 'inherit',
    env: { ...process.env }
  });
} catch (error) {
  console.error('❌ Tests failed:', error.message);
  process.exit(1);
}