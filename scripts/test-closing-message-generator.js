/**
 * Test script for closing message generator
 * Verifies all messages are under 100 characters and meet requirements
 */

const { generateClosingMessage } = require('../dist/services/conversation-closing');

console.log('Testing Closing Message Generator\n');
console.log('='.repeat(80));

// Test cases
const testCases = [
  { name: 'Basic (no context)', args: [] },
  { name: 'With name only', args: ['John'] },
  { name: 'With callback', args: [undefined, true, false] },
  { name: 'With callback and name', args: ['Sarah', true, false] },
  { name: 'With appointment', args: [undefined, false, true] },
  { name: 'With appointment and name', args: ['Michael', false, true] },
  { name: 'Long name test', args: ['Christopher Alexander', false, false] },
  { name: 'Appointment priority over callback', args: ['Jane', true, true] }
];

let allPassed = true;

testCases.forEach(({ name, args }) => {
  const message = generateClosingMessage(...args);
  const length = message.length;
  const passed = length < 100;
  
  console.log(`\n${name}:`);
  console.log(`  Message: "${message}"`);
  console.log(`  Length: ${length} characters`);
  console.log(`  Status: ${passed ? '✓ PASS' : '✗ FAIL'} (${passed ? 'under' : 'over'} 100 chars)`);
  
  // Verify requirements
  const hasThankYou = message.toLowerCase().includes('thank');
  const hasNoQuestion = !message.includes('?');
  const hasNoPrompt = !message.toLowerCase().includes('would you') && 
                       !message.toLowerCase().includes('can i') &&
                       !message.toLowerCase().includes('interested');
  
  console.log(`  Requirements:`);
  console.log(`    - Contains "thank you": ${hasThankYou ? '✓' : '✗'}`);
  console.log(`    - No questions: ${hasNoQuestion ? '✓' : '✗'}`);
  console.log(`    - No conversion prompts: ${hasNoPrompt ? '✓' : '✗'}`);
  
  if (!passed || !hasThankYou || !hasNoQuestion || !hasNoPrompt) {
    allPassed = false;
  }
});

console.log('\n' + '='.repeat(80));
console.log(`\nOverall: ${allPassed ? '✓ ALL TESTS PASSED' : '✗ SOME TESTS FAILED'}`);

process.exit(allPassed ? 0 : 1);
