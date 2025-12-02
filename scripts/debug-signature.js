const crypto = require('crypto');

// Test signature verification with actual values from logs
const appSecret = '45ac05c39ef8550e930831a9519e5529';

// Sample payload and signature from the logs
const testPayload = '{"object":"whatsapp_business_account","entry":[{"id":"123456789","changes":[{"value":{"messaging_product":"whatsapp","metadata":{"display_phone_number":"15551234567","phone_number_id":"808991932304827"},"messages":[{"from":"16315551181","id":"wamid.test123","timestamp":"1732134000","text":{"body":"Hello"},"type":"text"}]},"field":"messages"}]}]}';

// Signature from logs (example)
const testSignature = 'sha256=c8512adf3e47cf482f09d4c9d9796851f2a655e54c79324a88c77cb65ef9dbda';

function verifyWebhookSignature(payload, signature, secret) {
  try {
    if (!payload || !signature || !secret) {
      console.log('Missing required parameters');
      return false;
    }

    // Remove 'sha256=' prefix if present
    const cleanSignature = signature.replace('sha256=', '');
    console.log('Clean signature:', cleanSignature);
    
    // Validate signature format (should be hex)
    if (!/^[a-f0-9]+$/i.test(cleanSignature)) {
      console.log('Invalid signature format');
      return false;
    }
    
    // Create HMAC hash using the app secret
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(payload, 'utf8')
      .digest('hex');
    
    console.log('Expected signature:', expectedSignature);
    console.log('Received signature:', cleanSignature);
    console.log('Signatures match:', expectedSignature === cleanSignature);
    
    // Compare signatures using timing-safe comparison to prevent timing attacks
    return crypto.timingSafeEqual(
      Buffer.from(cleanSignature, 'hex'),
      Buffer.from(expectedSignature, 'hex')
    );
  } catch (error) {
    console.error('Signature verification error:', error.message);
    return false;
  }
}

console.log('Testing signature verification...');
console.log('App Secret:', appSecret);
console.log('Test Payload Length:', testPayload.length);
console.log('Test Signature:', testSignature);

const result = verifyWebhookSignature(testPayload, testSignature, appSecret);
console.log('Verification Result:', result);

// Test with a simple payload to see if our logic works
const simplePayload = 'test';
const simpleSignature = crypto
  .createHmac('sha256', appSecret)
  .update(simplePayload, 'utf8')
  .digest('hex');

console.log('\nTesting with simple payload...');
console.log('Simple payload:', simplePayload);
console.log('Generated signature:', simpleSignature);

const simpleResult = verifyWebhookSignature(simplePayload, 'sha256=' + simpleSignature, appSecret);
console.log('Simple verification result:', simpleResult);