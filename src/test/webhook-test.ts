import { handler } from '../handlers/webhook';
import { APIGatewayProxyEvent } from 'aws-lambda';
import * as crypto from 'crypto';
import { config } from '../config';

/**
 * Test suite for webhook functionality
 * Run this to verify webhook works before deployment
 */

// Mock WhatsApp message payload
const mockWhatsAppPayload = {
  object: 'whatsapp_business_account',
  entry: [
    {
      id: 'test-entry-id',
      changes: [
        {
          value: {
            messaging_product: 'whatsapp',
            metadata: {
              display_phone_number: '1234567890',
              phone_number_id: 'test-phone-id'
            },
            messages: [
              {
                from: '1234567890',
                id: 'test-message-id',
                timestamp: '1234567890',
                text: {
                  body: 'Hello, this is a test message!'
                },
                type: 'text'
              }
            ]
          },
          field: 'messages'
        }
      ]
    }
  ]
};

/**
 * Generate HMAC-SHA256 signature for testing
 */
function generateTestSignature(payload: string, secret: string): string {
  return 'sha256=' + crypto
    .createHmac('sha256', secret)
    .update(payload, 'utf8')
    .digest('hex');
}

/**
 * Create mock API Gateway event
 */
function createMockEvent(
  method: 'GET' | 'POST',
  queryParams?: Record<string, string>,
  body?: string,
  headers?: Record<string, string>
): APIGatewayProxyEvent {
  return {
    httpMethod: method,
    path: '/webhook',
    pathParameters: null,
    queryStringParameters: queryParams || null,
    headers: headers || {},
    body: body || null,
    isBase64Encoded: false,
    multiValueHeaders: {},
    multiValueQueryStringParameters: null,
    stageVariables: null,
    requestContext: {
      accountId: 'test',
      apiId: 'test',
      protocol: 'HTTP/1.1',
      httpMethod: method,
      path: '/webhook',
      stage: 'test',
      requestId: 'test-request-id',
      requestTime: '01/Jan/2024:00:00:00 +0000',
      requestTimeEpoch: 1234567890,
      identity: {
        cognitoIdentityPoolId: null,
        accountId: null,
        cognitoIdentityId: null,
        caller: null,
        sourceIp: '127.0.0.1',
        principalOrgId: null,
        accessKey: null,
        cognitoAuthenticationType: null,
        cognitoAuthenticationProvider: null,
        userArn: null,
        userAgent: 'test-agent',
        user: null,
        apiKey: null,
        apiKeyId: null,
        clientCert: null
      },
      resourceId: 'test',
      resourcePath: '/webhook',
      authorizer: null
    },
    resource: '/webhook'
  } as APIGatewayProxyEvent;
}

/**
 * Test webhook verification (GET request)
 */
async function testWebhookVerification() {
  console.log('\n🧪 Testing webhook verification (GET request)...');
  
  const event = createMockEvent('GET', {
    'hub.mode': 'subscribe',
    'hub.verify_token': config.whatsapp.webhookVerifyToken,
    'hub.challenge': 'test-challenge-123'
  });

  const result = await handler(event);
  
  if (result.statusCode === 200 && result.body === 'test-challenge-123') {
    console.log('✅ Webhook verification test PASSED');
    return true;
  } else {
    console.log('❌ Webhook verification test FAILED');
    console.log('Expected: 200, "test-challenge-123"');
    console.log(`Got: ${result.statusCode}, "${result.body}"`);
    return false;
  }
}

/**
 * Test webhook verification with wrong token
 */
async function testWebhookVerificationWrongToken() {
  console.log('\n🧪 Testing webhook verification with wrong token...');
  
  const event = createMockEvent('GET', {
    'hub.mode': 'subscribe',
    'hub.verify_token': 'wrong-token',
    'hub.challenge': 'test-challenge-123'
  });

  const result = await handler(event);
  
  if (result.statusCode === 403) {
    console.log('✅ Wrong token rejection test PASSED');
    return true;
  } else {
    console.log('❌ Wrong token rejection test FAILED');
    console.log('Expected: 403');
    console.log(`Got: ${result.statusCode}`);
    return false;
  }
}

/**
 * Test webhook message processing (POST request)
 */
async function testWebhookMessage() {
  console.log('\n🧪 Testing webhook message processing (POST request)...');
  
  const payloadString = JSON.stringify(mockWhatsAppPayload);
  const signature = generateTestSignature(payloadString, config.whatsapp.webhookVerifyToken);
  
  const event = createMockEvent('POST', undefined, payloadString, {
    'x-hub-signature-256': signature,
    'content-type': 'application/json'
  });

  const result = await handler(event);
  
  if (result.statusCode === 200) {
    console.log('✅ Webhook message processing test PASSED');
    return true;
  } else {
    console.log('❌ Webhook message processing test FAILED');
    console.log('Expected: 200');
    console.log(`Got: ${result.statusCode}, "${result.body}"`);
    return false;
  }
}

/**
 * Test webhook message with invalid signature
 */
async function testWebhookMessageInvalidSignature() {
  console.log('\n🧪 Testing webhook message with invalid signature...');
  
  const payloadString = JSON.stringify(mockWhatsAppPayload);
  const invalidSignature = 'sha256=invalid-signature-123';
  
  const event = createMockEvent('POST', undefined, payloadString, {
    'x-hub-signature-256': invalidSignature,
    'content-type': 'application/json'
  });

  const result = await handler(event);
  
  if (result.statusCode === 403) {
    console.log('✅ Invalid signature rejection test PASSED');
    return true;
  } else {
    console.log('❌ Invalid signature rejection test FAILED');
    console.log('Expected: 403');
    console.log(`Got: ${result.statusCode}`);
    return false;
  }
}

/**
 * Test unsupported HTTP method
 */
async function testUnsupportedMethod() {
  console.log('\n🧪 Testing unsupported HTTP method...');
  
  const event = createMockEvent('PUT' as any);
  const result = await handler(event);
  
  if (result.statusCode === 405) {
    console.log('✅ Unsupported method test PASSED');
    return true;
  } else {
    console.log('❌ Unsupported method test FAILED');
    console.log('Expected: 405');
    console.log(`Got: ${result.statusCode}`);
    return false;
  }
}

/**
 * Run all webhook tests
 */
export async function runWebhookTests(): Promise<boolean> {
  console.log('🚀 Starting webhook functionality tests...');
  console.log(`Using verify token: ${config.whatsapp.webhookVerifyToken}`);
  
  const tests = [
    testWebhookVerification,
    testWebhookVerificationWrongToken,
    testWebhookMessage,
    testWebhookMessageInvalidSignature,
    testUnsupportedMethod
  ];

  let passedTests = 0;
  
  for (const test of tests) {
    try {
      const passed = await test();
      if (passed) passedTests++;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.log(`❌ Test failed with error: ${errorMessage}`);
    }
  }
  
  console.log(`\n📊 Test Results: ${passedTests}/${tests.length} tests passed`);
  
  if (passedTests === tests.length) {
    console.log('🎉 All webhook tests PASSED! Your webhook is ready for deployment.');
    return true;
  } else {
    console.log('⚠️  Some tests FAILED. Please fix issues before deployment.');
    return false;
  }
}

// Run tests if this file is executed directly
if (require.main === module) {
  runWebhookTests().catch(console.error);
}