/**
 * Test Quick Response System
 * Tests the new quick response functionality
 */

// Mock the config
process.env.BUSINESS_NAME = 'test-business';
process.env.BUSINESS_LOCATION = 'London, United Kingdom';
process.env.BUSINESS_PHONE = '+44 20 1234 5678';
process.env.BUSINESS_EMAIL = 'info@test.com';
process.env.BUSINESS_HOURS = 'Mon-Fri: 9AM-6PM';
process.env.BOOKING_LINK = 'https://test.com/book';
process.env.LOCATION_KEYWORDS = 'location,address,where are you';
process.env.CONTACT_KEYWORDS = 'phone,contact,call';
process.env.HOURS_KEYWORDS = 'hours,open,opening times';
process.env.BOOKING_KEYWORDS = 'book,schedule,appointment';

// Build TypeScript first
const { execSync } = require('child_process');
console.log('🔧 Building TypeScript...\n');
execSync('npm run build', { stdio: 'inherit' });

// Import after build
const { quickResponseService } = require('../dist/services/quick-response');

console.log('\n🧪 Testing Quick Response System...\n');

// Test cases
const testCases = [
  {
    name: 'Location Query',
    message: { text: "What's your location?", from: 'test', messageId: '1', timestamp: Date.now(), type: 'text' },
    expectedMatch: true,
    expectedType: 'location'
  },
  {
    name: 'Contact Query',
    message: { text: "What's your phone number?", from: 'test', messageId: '2', timestamp: Date.now(), type: 'text' },
    expectedMatch: true,
    expectedType: 'contact'
  },
  {
    name: 'Hours Query',
    message: { text: "When are you open?", from: 'test', messageId: '3', timestamp: Date.now(), type: 'text' },
    expectedMatch: true,
    expectedType: 'hours'
  },
  {
    name: 'Booking Query',
    message: { text: "I want to book a consultation", from: 'test', messageId: '4', timestamp: Date.now(), type: 'text' },
    expectedMatch: true,
    expectedType: 'booking'
  },
  {
    name: 'General Query (No Match)',
    message: { text: "Tell me about your products", from: 'test', messageId: '5', timestamp: Date.now(), type: 'text' },
    expectedMatch: false,
    expectedType: null
  }
];

let passed = 0;
let failed = 0;

testCases.forEach(test => {
  console.log(`🧪 Testing: ${test.name}`);
  console.log(`   Message: "${test.message.text}"`);
  
  const result = quickResponseService.checkForQuickResponse(test.message, 'TestUser');
  
  if (result.matched === test.expectedMatch) {
    if (!test.expectedMatch || result.responseType === test.expectedType) {
      console.log(`   ✅ PASSED`);
      if (result.matched) {
        console.log(`   Response: "${result.response.substring(0, 80)}..."`);
      }
      passed++;
    } else {
      console.log(`   ❌ FAILED - Wrong type: expected ${test.expectedType}, got ${result.responseType}`);
      failed++;
    }
  } else {
    console.log(`   ❌ FAILED - Expected match: ${test.expectedMatch}, got: ${result.matched}`);
    failed++;
  }
  console.log('');
});

// Test statistics
console.log('📊 Quick Response Statistics:');
const stats = quickResponseService.getQuickResponseStats();
console.log(`   Total Keywords: ${stats.totalKeywords}`);
console.log(`   Configured Responses: ${stats.configuredResponses}`);
console.log(`   Keywords by Type:`, stats.keywordsByType);
console.log('');

// Test available responses
console.log('📋 Available Quick Responses:');
const available = quickResponseService.getAvailableQuickResponses();
console.log(`   Location: ${available.location ? '✅' : '❌'}`);
console.log(`   Contact: ${available.contact ? '✅' : '❌'}`);
console.log(`   Hours: ${available.hours ? '✅' : '❌'}`);
console.log(`   Booking: ${available.booking ? '✅' : '❌'}`);
console.log('');

console.log(`📊 Test Results: ${passed}/${testCases.length} tests passed`);
if (failed > 0) {
  console.log(`⚠️  ${failed} test(s) FAILED`);
  process.exit(1);
} else {
  console.log('✅ All tests PASSED!');
  process.exit(0);
}
