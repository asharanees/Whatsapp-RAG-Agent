/**
 * Test script to verify CONVERSATION_INACTIVITY_HOURS configuration
 */

require('dotenv').config();

// Test 1: Check environment variable
console.log('=== Environment Variable Test ===');
console.log('CONVERSATION_INACTIVITY_HOURS:', process.env.CONVERSATION_INACTIVITY_HOURS);

// Test 2: Check config service
const { config } = require('../dist/config');
console.log('\n=== Config Service Test ===');
console.log('config.conversationClosing.inactivityHours:', config.conversationClosing.inactivityHours);

// Test 3: Check conversation-closing service
const { getInactivityHours } = require('../dist/services/conversation-closing');
console.log('\n=== Conversation Closing Service Test ===');
console.log('getInactivityHours():', getInactivityHours());

// Test 4: Verify default value when env var is not set
console.log('\n=== Default Value Test ===');
const originalValue = process.env.CONVERSATION_INACTIVITY_HOURS;
delete process.env.CONVERSATION_INACTIVITY_HOURS;

// Re-import to test default
delete require.cache[require.resolve('../dist/config')];
const { config: configWithDefault } = require('../dist/config');
console.log('Default value (when env var not set):', configWithDefault.conversationClosing.inactivityHours);

// Restore original value
process.env.CONVERSATION_INACTIVITY_HOURS = originalValue;

console.log('\n✅ All configuration tests completed!');
