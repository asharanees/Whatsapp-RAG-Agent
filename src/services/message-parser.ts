import { logger } from '../utils/logger';
import { WhatsAppMessage, WhatsAppMessagePayload } from '../types';

/**
 * Message Parser Service
 * Parses WhatsApp webhook payloads and extracts message information
 */
export class MessageParser {
  /**
   * Parse WhatsApp message payload into standardized format
   */
  static parseMessage(payload: WhatsAppMessagePayload): WhatsAppMessage | null {
    try {
      // Validate required fields
      if (!payload.from || !payload.id || !payload.timestamp) {
        logger.warn('Invalid message payload: missing required fields', {
          from: payload.from,
          id: payload.id,
          timestamp: payload.timestamp
        });
        return null;
      }

      // Parse timestamp
      const timestamp = parseInt(payload.timestamp);
      if (isNaN(timestamp)) {
        logger.warn('Invalid timestamp in message payload', { timestamp: payload.timestamp });
        return null;
      }

      // Extract text content based on message type
      let text = '';
      let messageType: WhatsAppMessage['type'] = 'text';

      switch (payload.type) {
        case 'text':
          text = payload.text?.body || '';
          messageType = 'text';
          break;
        
        case 'interactive':
          // Handle button responses
          const buttonReply = (payload as any).interactive?.button_reply;
          if (buttonReply) {
            // Map button IDs to user-friendly text
            const buttonTextMap: Record<string, string> = {
              'book_consultation': 'book consultation',
              'request_callback': 'callback'
            };
            text = buttonTextMap[buttonReply.id] || buttonReply.title || '[Button Response]';
            logger.info('Button response received', {
              buttonId: buttonReply.id,
              mappedText: text
            });
          } else {
            text = '[Interactive Message]';
          }
          messageType = 'text';
          break;
        
        case 'image':
          text = payload.image?.caption || '[Image]';
          messageType = 'image';
          break;
        
        case 'document':
          text = payload.document?.caption || payload.document?.filename || '[Document]';
          messageType = 'document';
          break;
        
        case 'audio':
          text = '[Audio Message]';
          messageType = 'document'; // Treat as document for now
          break;
        
        case 'video':
          text = payload.video?.caption || '[Video]';
          messageType = 'image'; // Treat as image for now
          break;
        
        default:
          text = `[${payload.type || 'Unknown'} Message]`;
          messageType = 'text';
          logger.info('Unsupported message type received', { type: payload.type });
      }

      const parsedMessage: WhatsAppMessage = {
        from: payload.from,
        text: text.trim(),
        timestamp,
        messageId: payload.id,
        type: messageType
      };

      logger.info('Message parsed successfully', {
        from: parsedMessage.from,
        type: parsedMessage.type,
        textLength: parsedMessage.text.length,
        messageId: parsedMessage.messageId
      });

      return parsedMessage;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error parsing message payload', {
        error: errorMessage,
        payload: JSON.stringify(payload).substring(0, 500)
      });
      return null;
    }
  }

  /**
   * Validate message content for processing
   */
  static validateMessage(message: WhatsAppMessage): { isValid: boolean; reason?: string } {
    // Check for empty text
    if (!message.text || message.text.trim().length === 0) {
      return { isValid: false, reason: 'Empty message text' };
    }

    // Check message length (WhatsApp limit is 4096 characters)
    if (message.text.length > 4096) {
      return { isValid: false, reason: 'Message too long' };
    }

    // Check for spam patterns (basic)
    const spamPatterns = [
      /(.)\1{10,}/, // Repeated characters
      /https?:\/\/[^\s]+/gi // Multiple URLs (basic check)
    ];

    for (const pattern of spamPatterns) {
      if (pattern.test(message.text)) {
        logger.warn('Potential spam message detected', {
          from: message.from,
          pattern: pattern.toString()
        });
        // Don't reject, just log for now
      }
    }

    return { isValid: true };
  }

  /**
   * Extract user intent from message text
   */
  static extractIntent(messageText: string): {
    intent: 'greeting' | 'question' | 'appointment' | 'callback' | 'human' | 'general';
    confidence: number;
    keywords: string[];
  } {
    const text = messageText.toLowerCase().trim();
    const keywords: string[] = [];

    // Greeting patterns
    const greetingPatterns = [
      /^(hi|hello|hey|good morning|good afternoon|good evening)/,
      /^(hola|namaste|salaam)/
    ];

    // Appointment patterns
    const appointmentPatterns = [
      /\b(appointment|book|schedule|meeting|consultation|visit)\b/,
      /\b(available|free time|slot)\b/,
      /\b(when can|what time)\b/
    ];

    // Callback patterns
    const callbackPatterns = [
      /\b(callback|call back|call me|phone me|ring me)\b/,
      /\b(need.*call|want.*call|request.*call)\b/,
      /\b(speak.*phone|talk.*phone)\b/
    ];

    // Human agent patterns
    const humanPatterns = [
      /\b(human|agent|representative|person|staff)\b/,
      /\b(speak to|talk to|connect me)\b/,
      /\b(customer service|support)\b/
    ];

    // Question patterns
    const questionPatterns = [
      /\?$/,
      /^(what|how|when|where|why|who|can|do|does|is|are)/,
      /\b(help|assist|support|info|information)\b/
    ];

    // Check patterns and assign intent
    if (greetingPatterns.some(pattern => pattern.test(text))) {
      keywords.push('greeting');
      return { intent: 'greeting', confidence: 0.9, keywords };
    }

    if (humanPatterns.some(pattern => pattern.test(text))) {
      keywords.push('human');
      return { intent: 'human', confidence: 0.85, keywords };
    }

    if (appointmentPatterns.some(pattern => pattern.test(text))) {
      keywords.push('appointment');
      return { intent: 'appointment', confidence: 0.8, keywords };
    }

    if (callbackPatterns.some(pattern => pattern.test(text))) {
      keywords.push('callback');
      return { intent: 'callback', confidence: 0.8, keywords };
    }

    if (questionPatterns.some(pattern => pattern.test(text))) {
      keywords.push('question');
      return { intent: 'question', confidence: 0.7, keywords };
    }

    return { intent: 'general', confidence: 0.5, keywords: ['general'] };
  }

  /**
   * Clean and normalize message text for processing
   */
  static normalizeText(text: string): string {
    return text
      .trim()
      .replace(/\s+/g, ' ') // Replace multiple spaces with single space
      .replace(/[^\w\s.,!?-]/g, '') // Remove special characters except basic punctuation
      .substring(0, 1000); // Limit length for processing
  }
}

export const messageParser = MessageParser;