/**
 * Test script for first-person voice improvements
 * Verifies that third-party language is removed from responses
 */

// Mock the response post-processor behavior
const testCases = [
  {
    input: "Happy to help! According to the search results, Sunshades & Shutters LTD offers a variety of shutter types.",
    expected: "We offer a variety of shutter types.",
    description: "Remove 'Happy to help!', 'According to the search results', convert business name to 'We'"
  },
  {
    input: "Based on the search results, we offer wood blinds, fabric blinds, and aluminum blinds.",
    expected: "We offer wood blinds, fabric blinds, and aluminum blinds.",
    description: "Remove 'Based on the search results'"
  },
  {
    input: "The website offers café style shutters as one of their shutter options.",
    expected: "We offer café style shutters as one of their shutter options.",
    description: "Convert 'The website offers' to 'We offer'"
  },
  {
    input: "However, the search results do not provide any specific pricing information.",
    expected: "However, I don't have any specific pricing information.",
    description: "Convert 'search results do not provide' to 'I don't have'"
  },
  {
    input: "Sunshades & Shutters LTD offers a variety of shutters. (Source 1)",
    expected: "We offer a variety of shutters.",
    description: "Convert business name to 'We' and remove source citations"
  },
  {
    input: "The company provides comprehensive after-sales support.",
    expected: "We provide comprehensive after-sales support.",
    description: "Convert 'The company provides' to 'We provide'"
  },
  {
    input: "According to our website, we're located at The Bridge Workspace.",
    expected: "We're located at The Bridge Workspace.",
    description: "Remove 'According to our website'"
  }
];

console.log('Testing Third-Party Language Removal\n');
console.log('=' .repeat(60));

// Simulate the patterns
const THIRD_PARTY_PATTERNS = [
  // Generic helper phrases
  { pattern: /happy to help!\s*/gi, replacement: '' },
  
  // "Search results" references
  { pattern: /according to the search results,?\s*/gi, replacement: '' },
  { pattern: /based on the search results,?\s*/gi, replacement: '' },
  { pattern: /however,?\s+the search results do not provide/gi, replacement: 'However, I don\'t have' },
  { pattern: /the search results do not provide/gi, replacement: 'I don\'t have' },
  { pattern: /the search results (?:show|indicate|mention|state|provide|suggest)\s+(?:that\s+)?/gi, replacement: '' },
  
  // "Website" references - convert to first person
  { pattern: /the website (?:offers|mentions|says|states|provides|describes|indicates|shows)\s+(?:that\s+)?/gi, replacement: 'We offer ' },
  { pattern: /according to (?:the website|our website),?\s*/gi, replacement: '' },
  { pattern: /based on (?:the website|our website),?\s*/gi, replacement: '' },
  
  // Third-person business references - convert to first person
  { pattern: /Sunshades & Shutters LTD offers/gi, replacement: 'We offer' },
  { pattern: /Sunshades & Shutters offers/gi, replacement: 'We offer' },
  { pattern: /Sunshades Shutters offers/gi, replacement: 'We offer' },
  { pattern: /the company offers/gi, replacement: 'We offer' },
  { pattern: /the company provides/gi, replacement: 'We provide' },
  { pattern: /they offer/gi, replacement: 'We offer' },
  { pattern: /they provide/gi, replacement: 'We provide' },
  
  // Source citations that sound third-party
  { pattern: /\(Source \d+\)/gi, replacement: '' },
  { pattern: /\(source \d+\)/gi, replacement: '' }
];

function removeThirdPartyLanguage(text) {
  let cleaned = text;
  
  for (const { pattern, replacement } of THIRD_PARTY_PATTERNS) {
    cleaned = cleaned.replace(pattern, replacement);
  }
  
  // Clean up spacing
  cleaned = cleaned
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+\./g, '.')
    .replace(/\s+,/g, ',')
    .replace(/\.\s*\./g, '.')
    .trim();
  
  // Capitalize first letter
  if (cleaned.length > 0 && cleaned[0] === cleaned[0].toLowerCase()) {
    cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  }
  
  return cleaned;
}

let passed = 0;
let failed = 0;

testCases.forEach((testCase, index) => {
  console.log(`\nTest ${index + 1}: ${testCase.description}`);
  console.log(`Input:    "${testCase.input}"`);
  
  const result = removeThirdPartyLanguage(testCase.input);
  console.log(`Output:   "${result}"`);
  console.log(`Expected: "${testCase.expected}"`);
  
  if (result === testCase.expected) {
    console.log('✓ PASSED');
    passed++;
  } else {
    console.log('✗ FAILED');
    failed++;
  }
});

console.log('\n' + '='.repeat(60));
console.log(`\nResults: ${passed} passed, ${failed} failed out of ${testCases.length} tests`);

if (failed === 0) {
  console.log('\n✓ All tests passed! Third-party language removal is working correctly.');
} else {
  console.log('\n✗ Some tests failed. Review the patterns and logic.');
  process.exit(1);
}
