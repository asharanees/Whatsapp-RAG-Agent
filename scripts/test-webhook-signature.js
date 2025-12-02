const crypto = require('crypto');

// Your current app secret
const appSecret = '45ac05c39ef8550e930831a9519e5529';

// Test with a sample WhatsApp webhook payload
const samplePayload = JSON.stringify({
  "object": "whatsapp_business_account",
  "entry": [{
    "id": "WHATSAPP_BUSINESS_ACCOUNT_ID",
    "changes": [{
      "value": {
        "messaging_product": "whatsapp",
        "metadata": {
          "display_phone_number": "PHONE_NUMBER",
          "phone_number_id": "PHONE_NUMBER_ID"
        },
        "messages": [{
          "from": "PHONE_NUMBER",
          "id": "wamid.ID",
          "timestamp": "TIMESTAMP",
          "text": {
            "body": "MESSAGE_BODY"
          },
          "type": "text"
        }]
      },
      "field": "messages"
    }]
  }]
});

console.log('Testing webhook signature generation...');
console.log('App Secret:', appSecret);
console.log('Sample Payload:', samplePayload);

// Generate what the signature should be
const expectedSignature = crypto
  .createHmac('sha256', appSecret)
  .update(samplePayload, 'utf8')
  .digest('hex');

console.log('Expected Signature:', 'sha256=' + expectedSignature);

// Test verification
function verifySignature(payload, signature, secret) {
  const cleanSignature = signature.replace('sha256=', '');
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(payload, 'utf8')
    .digest('hex');
  
  return expectedSig === cleanSignature;
}

const testResult = verifySignature(samplePayload, 'sha256=' + expectedSignature, appSecret);
console.log('Verification Test Result:', testResult);

// Instructions for user
console.log('\n=== INSTRUCTIONS ===');
console.log('1. Go to https://developers.facebook.com/apps/');
console.log('2. Select your WhatsApp Business app');
console.log('3. Go to App Settings > Basic');
console.log('4. Check if the App Secret matches:', appSecret);
console.log('5. If different, update your .env file with the correct App Secret');
console.log('6. Also verify your webhook URL is set to:');
console.log('   https://ozkzs0fmtf.execute-api.us-east-1.amazonaws.com/dev/webhook');