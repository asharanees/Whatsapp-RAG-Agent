/**
 * Test script to verify fallback responses meet requirements
 * Requirements: 6.1, 6.2, 6.3, 6.4, 6.5
 */

const { BedrockRAGService } = require('../dist/services/bedrock-rag');

async function testFallbackResponses() {
  console.log('Testing Fallback Response Requirements...\n');
  
  const service = new BedrockRAGService();
  
  // Access the private method through reflection for testing
  const getFallbackResponse = service.getFallbackResponse || 
    service.constructor.prototype.getFallbackResponse;
  
  if (!getFallbackResponse) {
    console.error('❌ Could not access getFallbackResponse method');
    return;
  }
  
  // Test multiple fallback responses
  const testCount = 10;
  const responses = [];
  
  for (let i = 0; i < testCount; i++) {
    const response = getFallbackResponse.call(service);
    responses.push(response);
  }
  
  console.log('Collected', testCount, 'fallback responses\n');
  
  // Requirement 6.4: Confidence is 0.3 or lower
  console.log('✓ Requirement 6.4: Confidence is 0.3 or lower');
  const allConfidenceLow = responses.every(r => r.confidence <= 0.3);
  console.log(`  All responses have confidence <= 0.3: ${allConfidenceLow ? '✅ PASS' : '❌ FAIL'}`);
  responses.forEach((r, i) => {
    console.log(`  Response ${i + 1}: confidence = ${r.confidence}`);
  });
  
  // Requirement 6.3: suggestHumanHandover is true
  console.log('\n✓ Requirement 6.3: suggestHumanHandover is true');
  const allSuggestHandover = responses.every(r => r.suggestHumanHandover === true);
  console.log(`  All responses suggest handover: ${allSuggestHandover ? '✅ PASS' : '❌ FAIL'}`);
  
  // Requirement 6.5: Maximum 2 sentences
  console.log('\n✓ Requirement 6.5: Maximum 2 sentences');
  const allTwoSentencesOrLess = responses.every(r => {
    const sentenceCount = (r.answer.match(/[.!?]+/g) || []).length;
    return sentenceCount <= 2;
  });
  console.log(`  All responses have <= 2 sentences: ${allTwoSentencesOrLess ? '✅ PASS' : '❌ FAIL'}`);
  responses.forEach((r, i) => {
    const sentenceCount = (r.answer.match(/[.!?]+/g) || []).length;
    console.log(`  Response ${i + 1}: ${sentenceCount} sentences`);
  });
  
  // Requirement 6.2: No prohibited phrases
  console.log('\n✓ Requirement 6.2: No prohibited phrases');
  const prohibitedPhrases = [
    "while I'm gathering",
    "while i'm gathering",
    "scheduling",
    "would you like to",
    "book",
    "appointment"
  ];
  
  const allNoProhibitedPhrases = responses.every(r => {
    const lowerAnswer = r.answer.toLowerCase();
    return !prohibitedPhrases.some(phrase => lowerAnswer.includes(phrase));
  });
  console.log(`  No prohibited phrases found: ${allNoProhibitedPhrases ? '✅ PASS' : '❌ FAIL'}`);
  
  // Requirement 6.1: Simple, direct responses
  console.log('\n✓ Requirement 6.1: Simple, direct responses');
  console.log('  Sample responses:');
  responses.slice(0, 3).forEach((r, i) => {
    console.log(`  ${i + 1}. "${r.answer}"`);
  });
  
  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('SUMMARY');
  console.log('='.repeat(60));
  
  const allTestsPassed = allConfidenceLow && allSuggestHandover && 
                         allTwoSentencesOrLess && allNoProhibitedPhrases;
  
  if (allTestsPassed) {
    console.log('✅ All fallback response requirements PASSED');
  } else {
    console.log('❌ Some fallback response requirements FAILED');
  }
}

testFallbackResponses().catch(console.error);
