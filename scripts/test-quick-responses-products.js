/**
 * Test script for product-specific quick responses
 * Tests the new shutter types, blind types, and services quick responses
 */

// Load environment variables from .env file
require('dotenv').config();

const { QuickResponseService } = require('../dist/services/quick-response');

console.log('🧪 Testing Product-Specific Quick Responses\n');
console.log('='.repeat(60));

const testCases = [
  {
    name: 'Shutter Types - Direct',
    message: { from: '1234567890', text: 'What shutter types do you have?' },
    expectedType: 'shutter_types'
  },
  {
    name: 'Shutter Types - Variation 1',
    message: { from: '1234567890', text: 'Tell me about your shutter options' },
    expectedType: 'shutter_types'
  },
  {
    name: 'Shutter Types - Variation 2',
    message: { from: '1234567890', text: 'What types of shutters?' },
    expectedType: 'shutter_types'
  },
  {
    name: 'Blind Types - Direct',
    message: { from: '1234567890', text: 'What blind types do you offer?' },
    expectedType: 'blind_types'
  },
  {
    name: 'Blind Types - Variation 1',
    message: { from: '1234567890', text: 'Show me your blind options' },
    expectedType: 'blind_types'
  },
  {
    name: 'Blind Types - Variation 2',
    message: { from: '1234567890', text: 'What types of blinds?' },
    expectedType: 'blind_types'
  },
  {
    name: 'Services - Direct',
    message: { from: '1234567890', text: 'What services do you offer?' },
    expectedType: 'services'
  },
  {
    name: 'Services - Variation 1',
    message: { from: '1234567890', text: 'Tell me about your services' },
    expectedType: 'services'
  },
  {
    name: 'Services - Variation 2',
    message: { from: '1234567890', text: 'What do you offer?' },
    expectedType: 'services'
  },
  {
    name: 'Non-matching query',
    message: { from: '1234567890', text: 'How much does it cost?' },
    expectedType: null
  }
];

let passed = 0;
let failed = 0;

testCases.forEach((testCase, index) => {
  console.log(`\n${index + 1}. ${testCase.name}`);
  console.log(`   Query: "${testCase.message.text}"`);
  
  try {
    const result = QuickResponseService.checkForQuickResponse(testCase.message, 'TestUser');
    
    if (testCase.expectedType === null) {
      // Should NOT match
      if (!result.matched) {
        console.log(`   ✅ PASS - Correctly did not match`);
        passed++;
      } else {
        console.log(`   ❌ FAIL - Should not have matched but got: ${result.responseType}`);
        failed++;
      }
    } else {
      // Should match
      if (result.matched && result.responseType === testCase.expectedType) {
        console.log(`   ✅ PASS - Matched type: ${result.responseType}`);
        console.log(`   Response preview: ${result.response.substring(0, 100)}...`);
        
        // Verify response contains bullet points
        if (result.response.includes('•')) {
          console.log(`   ✅ Response formatted with bullet points`);
        } else {
          console.log(`   ⚠️  Warning: Response missing bullet points`);
        }
        
        passed++;
      } else if (result.matched) {
        console.log(`   ❌ FAIL - Expected ${testCase.expectedType} but got ${result.responseType}`);
        failed++;
      } else {
        console.log(`   ❌ FAIL - Should have matched ${testCase.expectedType} but didn't match`);
        failed++;
      }
    }
  } catch (error) {
    console.log(`   ❌ ERROR: ${error.message}`);
    failed++;
  }
});

console.log('\n' + '='.repeat(60));
console.log(`\n📊 Test Results: ${passed} passed, ${failed} failed`);

// Test statistics
console.log('\n📈 Quick Response Statistics:');
const stats = QuickResponseService.getQuickResponseStats();
console.log(`   Total Keywords: ${stats.totalKeywords}`);
console.log(`   Configured Responses: ${stats.configuredResponses}`);
console.log(`   Keywords by Type:`);
Object.entries(stats.keywordsByType).forEach(([type, count]) => {
  console.log(`     - ${type}: ${count} keywords`);
});

// Test available responses
console.log('\n✅ Available Quick Responses:');
const available = QuickResponseService.getAvailableQuickResponses();
Object.entries(available).forEach(([type, isAvailable]) => {
  console.log(`   ${isAvailable ? '✅' : '❌'} ${type}`);
});

console.log('\n' + '='.repeat(60));

if (failed === 0) {
  console.log('\n🎉 All tests passed!');
  process.exit(0);
} else {
  console.log(`\n⚠️  ${failed} test(s) failed`);
  process.exit(1);
}
