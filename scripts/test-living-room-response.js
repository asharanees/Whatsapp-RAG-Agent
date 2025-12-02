/**
 * Test the living room response fix
 */

const { ResponsePostProcessor } = require('../dist/services/response-post-processor');

const input = `We offer a variety of window dressing options that could be well-suited for a living room, including blinds, shutters, and awnings. the company has "many solutions to help you reduce your heat loss, which not only look cosy, but also have practical benefits too." This suggests that the company can provide options that are both aesthetically pleasing and functional for a living room. warranty information. We provide "comprehensive after-sales support" and that they "value every client and treat them like our family, ensuring that your specific needs and preferences are met with care and attention to detail." This suggests they may offer some form of warranty, but the exact details are not provided.`;

console.log('INPUT:');
console.log(input);
console.log('\n' + '='.repeat(80) + '\n');

const output = ResponsePostProcessor.process(input);

console.log('OUTPUT:');
console.log(output);
console.log('\n' + '='.repeat(80) + '\n');

// Debug: show the exact characters around "We have."
const idx = output.indexOf('We have.');
if (idx !== -1) {
  const snippet = output.substring(idx, idx + 20);
  console.log('DEBUG: Characters around "We have.":');
  console.log(JSON.stringify(snippet));
  console.log('');
}

// Check for issues
const issues = [];

if (output.includes('the company')) {
  issues.push('❌ Still contains "the company"');
}

if (output.includes('This suggests')) {
  issues.push('❌ Still contains "This suggests"');
}

if (output.includes('warranty information.')) {
  issues.push('❌ Still contains sentence fragment "warranty information."');
}

if (output.includes('that they')) {
  issues.push('❌ Still contains "that they"');
}

if (output.includes('We have. We')) {
  issues.push('❌ Contains orphaned "We have." fragment');
}

if (output.includes('We offer. We')) {
  issues.push('❌ Contains orphaned "We offer." fragment');
}

if (issues.length === 0) {
  console.log('✅ ALL CHECKS PASSED!');
} else {
  console.log('ISSUES FOUND:');
  issues.forEach(issue => console.log(issue));
  process.exit(1);
}
