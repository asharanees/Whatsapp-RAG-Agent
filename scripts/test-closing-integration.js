/**
 * Test script for conversation closing integration in message processor
 * Tests Requirements: 1.2, 1.3, 1.4, 1.5, 4.1, 4.3
 */

const { isClosingSignal, generateClosingMessage, isInactive } = require('../dist/services/conversation-closing');

console.log('=== Testing Conversation Closing Integration ===\n');

// Test 1: Closing signal detection
console.log('Test 1: Closing Signal Detection');
const closingMessages = [
  'thanks',
  'thank you',
  'bye',
  'goodbye',
  "that's all",
  'all set'
];

closingMessages.forEach(msg => {
  const isClosing = isClosingSignal(msg);
  console.log(`  "${msg}" -> ${isClosing ? '✓ CLOSING' : '✗ NOT CLOSING'}`);
});

// Test 2: Non-closing messages
console.log('\nTest 2: Non-Closing Messages');
const nonClosingMessages = [
  'hello',
  'I need help',
  'what are your prices?'
];

nonClosingMessages.forEach(msg => {
  const isClosing = isClosingSignal(msg);
  console.log(`  "${msg}" -> ${isClosing ? '✗ CLOSING (ERROR)' : '✓ NOT CLOSING'}`);
});

// Test 3: Closing message generation
console.log('\nTest 3: Closing Message Generation');

const testCases = [
  { name: undefined, callback: false, appointment: false, label: 'Basic' },
  { name: 'John', callback: false, appointment: false, label: 'With name' },
  { name: 'Sarah', callback: true, appointment: false, label: 'With callback' },
  { name: 'Mike', callback: false, appointment: true, label: 'With appointment' },
  { name: undefined, callback: true, appointment: false, label: 'Callback, no name' },
  { name: undefined, callback: false, appointment: true, label: 'Appointment, no name' }
];

testCases.forEach(test => {
  const message = generateClosingMessage(test.name, test.callback, test.appointment);
  const length = message.length;
  const under100 = length < 100 ? '✓' : '✗';
  console.log(`  ${test.label}: "${message}" (${length} chars) ${under100}`);
});

// Test 4: Inactivity detection
console.log('\nTest 4: Inactivity Detection');

const now = new Date();
const testDates = [
  { date: new Date(now.getTime() - 1 * 60 * 60 * 1000), hours: 1, expected: false },
  { date: new Date(now.getTime() - 12 * 60 * 60 * 1000), hours: 12, expected: false },
  { date: new Date(now.getTime() - 24 * 60 * 60 * 1000), hours: 24, expected: true },
  { date: new Date(now.getTime() - 48 * 60 * 60 * 1000), hours: 48, expected: true },
  { date: undefined, hours: 'N/A', expected: false }
];

testDates.forEach(test => {
  const inactive = isInactive(test.date);
  const match = inactive === test.expected ? '✓' : '✗';
  console.log(`  ${test.hours} hours ago -> ${inactive ? 'INACTIVE' : 'ACTIVE'} ${match}`);
});

console.log('\n=== Integration Test Complete ===');
console.log('\nNext steps:');
console.log('1. The message processor now checks for inactivity at the start');
console.log('2. Closed/inactive conversations are reopened when user sends a message');
console.log('3. Closing signals trigger closing message and mark conversation as closed');
console.log('4. lastUserMessageAt is updated after processing each message');
