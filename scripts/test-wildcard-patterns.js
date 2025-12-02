/**
 * Test script for wildcard pattern improvements
 * Tests response post-processor and quick response enhancements
 */

const { ResponsePostProcessor } = require('../dist/services/response-post-processor');
const { QuickResponseService } = require('../dist/services/quick-response');

console.log('='.repeat(80));
console.log('TESTING WILDCARD PATTERN IMPROVEMENTS');
console.log('='.repeat(80));

// Test cases for response post-processor
const testCases = [
  {
    name: 'Test 1: "the results show" removal',
    input: 'The results show that we offer shutters.',
    expected: 'We offer shutters.',
    category: 'wildcard'
  },
  {
    name: 'Test 2: "search results indicate" removal',
    input: 'The search results indicate that we serve London.',
    expected: 'We serve London.',
    category: 'wildcard'
  },
  {
    name: 'Test 3: "results mention" removal',
    input: 'The results mention that we provide installation.',
    expected: 'We provide installation.',
    category: 'wildcard'
  },
  {
    name: 'Test 4: "We serves" grammar fix',
    input: 'We serves customers in London and Surrey.',
    expected: 'We serve customers in London and Surrey.',
    category: 'grammar'
  },
  {
    name: 'Test 5: "We offers" grammar fix',
    input: 'We offers various shutter types.',
    expected: 'We offer various shutter types.',
    category: 'grammar'
  },
  {
    name: 'Test 6: "We provides" grammar fix',
    input: 'We provides professional installation.',
    expected: 'We provide professional installation.',
    category: 'grammar'
  },
  {
    name: 'Test 7: "they offer" to "We offer"',
    input: 'They offer shutters and blinds.',
    expected: 'We offer shutters and blinds.',
    category: 'third-person'
  },
  {
    name: 'Test 8: "their services" to "our services"',
    input: 'You can view their services online.',
    expected: 'You can view our services online.',
    category: 'third-person'
  },
  {
    name: 'Test 9: ". They provide" to ". We provide"',
    input: 'We are a company. They provide excellent service.',
    expected: 'We are a company. We provide excellent service.',
    category: 'third-person'
  },
  {
    name: 'Test 10: Source citation removal',
    input: 'We offer shutters (Source 1) and blinds (Source 2).',
    expected: 'We offer shutters and blinds.',
    category: 'citations'
  },
  {
    name: 'Test 11: "according to the results" removal',
    input: 'According to the results, we serve West London.',
    expected: 'We serve West London.',
    category: 'wildcard'
  },
  {
    name: 'Test 12: "based on search results" removal',
    input: 'Based on search results, we offer 10 year warranty.',
    expected: 'We offer 10 year warranty.',
    category: 'wildcard'
  },
  {
    name: 'Test 13: Complex third-person conversion',
    input: 'The results show that they serve London. They also provide installation.',
    expected: 'They serve London. We also provide installation.',
    category: 'complex'
  },
  {
    name: 'Test 14: "results do not provide" conversion',
    input: 'The results do not provide pricing information.',
    expected: 'I don\'t have pricing information.',
    category: 'wildcard'
  },
  {
    name: 'Test 15: Multiple grammar fixes',
    input: 'We serves London. We offers shutters. We provides installation.',
    expected: 'We serve London. We offer shutters. We provide installation.',
    category: 'grammar'
  }
];

console.log('\n📝 RESPONSE POST-PROCESSOR TESTS\n');

let passed = 0;
let failed = 0;

testCases.forEach((test, index) => {
  try {
    const result = ResponsePostProcessor.process(test.input);
    const success = result.trim() === test.expected.trim();
    
    if (success) {
      console.log(`✅ ${test.name}`);
      console.log(`   Category: ${test.category}`);
      passed++;
    } else {
      console.log(`❌ ${test.name}`);
      console.log(`   Category: ${test.category}`);
      console.log(`   Input:    "${test.input}"`);
      console.log(`   Expected: "${test.expected}"`);
      console.log(`   Got:      "${result}"`);
      failed++;
    }
  } catch (error) {
    console.log(`❌ ${test.name} - ERROR`);
    console.log(`   ${error.message}`);
    failed++;
  }
  console.log('');
});

// Test quick response service
console.log('\n📝 QUICK RESPONSE SERVICE TESTS\n');

const quickResponseTests = [
  {
    name: 'Test 1: "What locations u serve" matches service areas',
    message: { text: 'What locations u serve', from: '1234567890' },
    shouldMatch: true,
    expectedType: 'service_areas'
  },
  {
    name: 'Test 2: "What locations you serve" matches service areas',
    message: { text: 'What locations you serve', from: '1234567890' },
    shouldMatch: true,
    expectedType: 'service_areas'
  },
  {
    name: 'Test 3: "What are your service locations" matches service areas',
    message: { text: 'What are your service locations', from: '1234567890' },
    shouldMatch: true,
    expectedType: 'service_areas'
  },
  {
    name: 'Test 4: "Do you have warranty" matches services',
    message: { text: 'Do you have warranty', from: '1234567890' },
    shouldMatch: true,
    expectedType: 'services'
  },
  {
    name: 'Test 5: "What is your guarantee" matches services',
    message: { text: 'What is your guarantee', from: '1234567890' },
    shouldMatch: true,
    expectedType: 'services'
  },
  {
    name: 'Test 6: "What shutter types" matches shutter_types',
    message: { text: 'What shutter types', from: '1234567890' },
    shouldMatch: true,
    expectedType: 'shutter_types'
  }
];

quickResponseTests.forEach((test) => {
  try {
    const result = QuickResponseService.checkForQuickResponse(test.message);
    
    if (test.shouldMatch) {
      if (result.matched && result.responseType === test.expectedType) {
        console.log(`✅ ${test.name}`);
        console.log(`   Matched: ${result.responseType}`);
        console.log(`   Response preview: ${result.response?.substring(0, 60)}...`);
        passed++;
      } else {
        console.log(`❌ ${test.name}`);
        console.log(`   Expected type: ${test.expectedType}`);
        console.log(`   Got matched: ${result.matched}, type: ${result.responseType}`);
        failed++;
      }
    } else {
      if (!result.matched) {
        console.log(`✅ ${test.name}`);
        console.log(`   Correctly did not match`);
        passed++;
      } else {
        console.log(`❌ ${test.name}`);
        console.log(`   Should not match but got: ${result.responseType}`);
        failed++;
      }
    }
  } catch (error) {
    console.log(`❌ ${test.name} - ERROR`);
    console.log(`   ${error.message}`);
    failed++;
  }
  console.log('');
});

// Summary
console.log('='.repeat(80));
console.log('TEST SUMMARY');
console.log('='.repeat(80));
console.log(`✅ Passed: ${passed}`);
console.log(`❌ Failed: ${failed}`);
console.log(`📊 Total:  ${passed + failed}`);
console.log(`📈 Success Rate: ${((passed / (passed + failed)) * 100).toFixed(1)}%`);
console.log('='.repeat(80));

if (failed === 0) {
  console.log('\n🎉 ALL TESTS PASSED! Ready to deploy.\n');
  process.exit(0);
} else {
  console.log('\n⚠️  SOME TESTS FAILED. Please review before deploying.\n');
  process.exit(1);
}
