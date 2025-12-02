const { isClosingSignal, getClosingType } = require('../dist/services/conversation-closing');

console.log('Testing Closing Signal Detection\n');

const testCases = [
  // Thanks patterns
  'Thank you!',
  'thanks',
  'thx',
  'appreciate it',
  'grateful',
  
  // Goodbye patterns
  'bye',
  'goodbye',
  'see you later',
  'talk later',
  'take care',
  'cheers',
  
  // Complete patterns
  'that is all',
  'that\'s it',
  'all set',
  'done',
  'perfect',
  
  // Non-closing messages
  'I need help',
  'What are your prices?',
  'Can you call me?',
  'Hello'
];

testCases.forEach(msg => {
  const isClosing = isClosingSignal(msg);
  const type = getClosingType(msg);
  console.log(`"${msg}": ${isClosing ? '✓' : '✗'} closing -> ${type || 'none'}`);
});
