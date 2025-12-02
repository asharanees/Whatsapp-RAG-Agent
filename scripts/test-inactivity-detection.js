/**
 * Test script for inactivity detection functionality
 * Tests Requirements 4.1 and 4.2
 */

const { isInactive, getInactivityHours } = require('../dist/services/conversation-closing');

console.log('=== Testing Inactivity Detection ===\n');

// Test 1: Get inactivity hours (default)
console.log('Test 1: Get default inactivity hours');
const defaultHours = getInactivityHours();
console.log(`Default inactivity threshold: ${defaultHours} hours`);
console.log(`Expected: 24 hours`);
console.log(`✓ Pass: ${defaultHours === 24 ? 'YES' : 'NO'}\n`);

// Test 2: New conversation (no lastUserMessageAt)
console.log('Test 2: New conversation with no lastUserMessageAt');
const isNewInactive = isInactive(undefined);
console.log(`Is inactive: ${isNewInactive}`);
console.log(`Expected: false (new conversations are active)`);
console.log(`✓ Pass: ${!isNewInactive ? 'YES' : 'NO'}\n`);

// Test 3: Recent message (1 hour ago)
console.log('Test 3: Recent message (1 hour ago)');
const oneHourAgo = new Date(Date.now() - (1 * 60 * 60 * 1000));
const isRecentInactive = isInactive(oneHourAgo);
console.log(`Last message: ${oneHourAgo.toISOString()}`);
console.log(`Is inactive: ${isRecentInactive}`);
console.log(`Expected: false (less than 24 hours)`);
console.log(`✓ Pass: ${!isRecentInactive ? 'YES' : 'NO'}\n`);

// Test 4: Message 23 hours ago (just under threshold)
console.log('Test 4: Message 23 hours ago (just under threshold)');
const twentyThreeHoursAgo = new Date(Date.now() - (23 * 60 * 60 * 1000));
const isAlmostInactive = isInactive(twentyThreeHoursAgo);
console.log(`Last message: ${twentyThreeHoursAgo.toISOString()}`);
console.log(`Is inactive: ${isAlmostInactive}`);
console.log(`Expected: false (less than 24 hours)`);
console.log(`✓ Pass: ${!isAlmostInactive ? 'YES' : 'NO'}\n`);

// Test 5: Message exactly 24 hours ago (at threshold)
console.log('Test 5: Message exactly 24 hours ago (at threshold)');
const exactlyTwentyFourHoursAgo = new Date(Date.now() - (24 * 60 * 60 * 1000));
const isExactlyInactive = isInactive(exactlyTwentyFourHoursAgo);
console.log(`Last message: ${exactlyTwentyFourHoursAgo.toISOString()}`);
console.log(`Is inactive: ${isExactlyInactive}`);
console.log(`Expected: true (24 hours or more)`);
console.log(`✓ Pass: ${isExactlyInactive ? 'YES' : 'NO'}\n`);

// Test 6: Message 25 hours ago (over threshold)
console.log('Test 6: Message 25 hours ago (over threshold)');
const twentyFiveHoursAgo = new Date(Date.now() - (25 * 60 * 60 * 1000));
const isOverInactive = isInactive(twentyFiveHoursAgo);
console.log(`Last message: ${twentyFiveHoursAgo.toISOString()}`);
console.log(`Is inactive: ${isOverInactive}`);
console.log(`Expected: true (more than 24 hours)`);
console.log(`✓ Pass: ${isOverInactive ? 'YES' : 'NO'}\n`);

// Test 7: Message 48 hours ago (well over threshold)
console.log('Test 7: Message 48 hours ago (well over threshold)');
const fortyEightHoursAgo = new Date(Date.now() - (48 * 60 * 60 * 1000));
const isWellOverInactive = isInactive(fortyEightHoursAgo);
console.log(`Last message: ${fortyEightHoursAgo.toISOString()}`);
console.log(`Is inactive: ${isWellOverInactive}`);
console.log(`Expected: true (well over 24 hours)`);
console.log(`✓ Pass: ${isWellOverInactive ? 'YES' : 'NO'}\n`);

// Test 8: Custom inactivity hours via environment variable
console.log('Test 8: Custom inactivity hours (12 hours)');
process.env.CONVERSATION_INACTIVITY_HOURS = '12';
// Need to re-require to pick up new env var
delete require.cache[require.resolve('../dist/services/conversation-closing')];
const { isInactive: isInactiveCustom, getInactivityHours: getInactivityHoursCustom } = require('../dist/services/conversation-closing');
const customHours = getInactivityHoursCustom();
console.log(`Custom inactivity threshold: ${customHours} hours`);
console.log(`Expected: 12 hours`);
console.log(`✓ Pass: ${customHours === 12 ? 'YES' : 'NO'}`);

const thirteenHoursAgo = new Date(Date.now() - (13 * 60 * 60 * 1000));
const isCustomInactive = isInactiveCustom(thirteenHoursAgo);
console.log(`Last message: ${thirteenHoursAgo.toISOString()} (13 hours ago)`);
console.log(`Is inactive with 12-hour threshold: ${isCustomInactive}`);
console.log(`Expected: true (more than 12 hours)`);
console.log(`✓ Pass: ${isCustomInactive ? 'YES' : 'NO'}\n`);

console.log('=== All Tests Complete ===');
