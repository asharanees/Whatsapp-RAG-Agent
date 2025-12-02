import * as crypto from 'crypto';

/**
 * Verify WhatsApp webhook signature using HMAC-SHA256
 * WhatsApp signs webhook payloads with your app secret
 */
export function verifyWebhookSignature(
  payload: string,
  signature: string,
  secret: string
): boolean {
  try {
    if (!payload || !signature || !secret) {
      return false;
    }

    // Remove 'sha256=' prefix if present
    const cleanSignature = signature.replace('sha256=', '');
    
    // Validate signature format (should be hex)
    if (!/^[a-f0-9]+$/i.test(cleanSignature)) {
      return false;
    }
    
    // Create HMAC hash using the app secret
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(payload, 'utf8')
      .digest('hex');
    
    // Compare signatures using timing-safe comparison to prevent timing attacks
    return crypto.timingSafeEqual(
      Buffer.from(cleanSignature, 'hex'),
      Buffer.from(expectedSignature, 'hex')
    );
  } catch (error) {
    // Log error for debugging but don't expose details
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Signature verification error:', errorMessage);
    return false;
  }
}

/**
 * Validate WhatsApp webhook verification parameters
 */
export function validateWebhookVerification(
  mode: string | null,
  token: string | null,
  challenge: string | null,
  expectedToken: string
): { isValid: boolean; challenge?: string } {
  if (!mode || !token || !challenge) {
    return { isValid: false };
  }

  if (mode !== 'subscribe') {
    return { isValid: false };
  }

  if (token !== expectedToken) {
    return { isValid: false };
  }

  return { isValid: true, challenge };
}

/**
 * Generate a random ID for tracking purposes
 */
export function generateId(): string {
  return crypto.randomBytes(16).toString('hex');
}