import axios, { AxiosInstance } from 'axios';
import { logger } from '../utils/logger';
import { config } from '../config';
import { MessageResult } from '../types';
import { ResponseTemplatesService, ResponseTemplate, MessageFormattingOptions } from './response-templates';

interface DeliveryError {
  code: string;
  message: string;
  isRetryable: boolean;
  suggestedDelay?: number;
  fallbackMessage?: string;
}

interface MessageDeliveryStatus {
  messageId?: string;
  status: 'sent' | 'failed' | 'rate_limited' | 'blocked' | 'invalid_recipient';
  error?: DeliveryError;
  attempts: number;
  timestamp: Date;
}

interface FallbackMessageConfig {
  maxRetries: number;
  fallbackDelay: number;
  enableFallbackMessages: boolean;
  fallbackChannel?: 'sms' | 'email' | 'notification';
}

interface RateLimitConfig {
  maxRequestsPerSecond: number;
  maxRequestsPerMinute: number;
  requestQueue: Array<{ timestamp: number; resolve: Function; reject: Function }>;
}

interface RetryConfig {
  maxAttempts: number;
  baseDelay: number;
  maxDelay: number;
  backoffMultiplier: number;
}

export class WhatsAppService {
  private client: AxiosInstance;
  private readonly baseUrl = 'https://graph.facebook.com/v18.0';
  private accessToken: string;
  private phoneNumberId: string;
  
  // Rate limiting configuration
  private rateLimitConfig: RateLimitConfig = {
    maxRequestsPerSecond: 10,
    maxRequestsPerMinute: 600,
    requestQueue: []
  };
  
  // Retry configuration
  private retryConfig: RetryConfig = {
    maxAttempts: 3,
    baseDelay: 1000,
    maxDelay: 30000,
    backoffMultiplier: 2
  };

  // Fallback message configuration
  private fallbackConfig: FallbackMessageConfig = {
    maxRetries: 2,
    fallbackDelay: 5000,
    enableFallbackMessages: true
  };

  // Message delivery tracking
  private deliveryStatus: Map<string, MessageDeliveryStatus> = new Map();

  constructor() {
    this.accessToken = config.whatsapp.accessToken;
    this.phoneNumberId = config.whatsapp.phoneNumberId;
    
    this.client = axios.create({
      baseURL: this.baseUrl,
      timeout: 10000,
      headers: {
        'Authorization': `Bearer ${this.accessToken}`,
        'Content-Type': 'application/json'
      }
    });

    // Add request interceptor for logging
    this.client.interceptors.request.use(
      (config) => {
        logger.debug('WhatsApp API request', {
          method: config.method,
          url: config.url,
          data: config.data
        });
        return config;
      },
      (error) => {
        logger.error('WhatsApp API request error', { error: error.message });
        return Promise.reject(error);
      }
    );

    // Add response interceptor for logging
    this.client.interceptors.response.use(
      (response) => {
        logger.debug('WhatsApp API response', {
          status: response.status,
          data: response.data
        });
        return response;
      },
      (error) => {
        logger.error('WhatsApp API response error', {
          status: error.response?.status,
          data: error.response?.data,
          message: error.message
        });
        return Promise.reject(error);
      }
    );
  }

  /**
   * Rate limiting implementation to respect WhatsApp API limits
   */
  private async enforceRateLimit(): Promise<void> {
    return new Promise((resolve) => {
      const now = Date.now();
      
      // Clean old requests from queue (older than 1 minute)
      this.rateLimitConfig.requestQueue = this.rateLimitConfig.requestQueue.filter(
        req => now - req.timestamp < 60000
      );
      
      // Check if we're within rate limits
      const recentRequests = this.rateLimitConfig.requestQueue.filter(
        req => now - req.timestamp < 1000
      );
      
      if (recentRequests.length >= this.rateLimitConfig.maxRequestsPerSecond) {
        // Wait until we can make the request
        const oldestRequest = Math.min(...recentRequests.map(req => req.timestamp));
        const waitTime = 1000 - (now - oldestRequest);
        
        setTimeout(() => {
          this.rateLimitConfig.requestQueue.push({ timestamp: Date.now(), resolve, reject: () => {} });
          resolve();
        }, waitTime);
      } else {
        this.rateLimitConfig.requestQueue.push({ timestamp: now, resolve, reject: () => {} });
        resolve();
      }
    });
  }

  /**
   * Retry logic with exponential backoff
   */
  private async retryWithBackoff<T>(
    operation: () => Promise<T>,
    attempt: number = 1
  ): Promise<T> {
    try {
      return await operation();
    } catch (error: any) {
      if (attempt >= this.retryConfig.maxAttempts) {
        throw error;
      }

      // Check if error is retryable
      const isRetryable = this.isRetryableError(error);
      if (!isRetryable) {
        throw error;
      }

      const delay = Math.min(
        this.retryConfig.baseDelay * Math.pow(this.retryConfig.backoffMultiplier, attempt - 1),
        this.retryConfig.maxDelay
      );

      logger.warn(`WhatsApp API call failed, retrying in ${delay}ms`, {
        attempt,
        maxAttempts: this.retryConfig.maxAttempts,
        error: error.message
      });

      await new Promise(resolve => setTimeout(resolve, delay));
      return this.retryWithBackoff(operation, attempt + 1);
    }
  }

  /**
   * Check if an error is retryable
   */
  private isRetryableError(error: any): boolean {
    // Rate limiting errors
    if (error.response?.status === 429) return true;
    
    // Temporary server errors
    if (error.response?.status >= 500) return true;
    
    // Network errors
    if (error.code === 'ECONNRESET' || error.code === 'ETIMEDOUT') return true;
    
    // WhatsApp specific temporary errors
    if (error.response?.data?.error?.code === 131056) return true; // Temporary blocking
    
    return false;
  }

  /**
   * Classify and handle WhatsApp API errors
   */
  private classifyError(error: any): DeliveryError {
    const response = error.response;
    const data = response?.data;
    
    // Rate limiting errors
    if (response?.status === 429) {
      return {
        code: 'RATE_LIMITED',
        message: 'Rate limit exceeded',
        isRetryable: true,
        suggestedDelay: 60000, // 1 minute
        fallbackMessage: 'I\'m handling a lot of conversations right now. Please give me a moment to catch up!'
      };
    }

    // Authentication errors
    if (response?.status === 401) {
      return {
        code: 'UNAUTHORIZED',
        message: 'Invalid access token',
        isRetryable: false,
        fallbackMessage: 'I\'m experiencing authentication issues. Please try again later.'
      };
    }

    // Invalid recipient errors
    if (response?.status === 400 && data?.error?.code === 131026) {
      return {
        code: 'INVALID_RECIPIENT',
        message: 'Invalid phone number or recipient not on WhatsApp',
        isRetryable: false,
        fallbackMessage: 'Unable to deliver message to this number.'
      };
    }

    // Message blocked by WhatsApp
    if (response?.status === 400 && data?.error?.code === 131047) {
      return {
        code: 'MESSAGE_BLOCKED',
        message: 'Message blocked by WhatsApp policy',
        isRetryable: false,
        fallbackMessage: 'Message could not be delivered due to content restrictions.'
      };
    }

    // Temporary blocking
    if (data?.error?.code === 131056) {
      return {
        code: 'TEMPORARY_BLOCK',
        message: 'Temporarily blocked by WhatsApp',
        isRetryable: true,
        suggestedDelay: 300000, // 5 minutes
        fallbackMessage: 'Temporarily unable to send messages. Will retry shortly.'
      };
    }

    // Server errors
    if (response?.status >= 500) {
      return {
        code: 'SERVER_ERROR',
        message: 'WhatsApp server error',
        isRetryable: true,
        suggestedDelay: 30000, // 30 seconds
        fallbackMessage: 'WhatsApp service is temporarily unavailable. Retrying...'
      };
    }

    // Network errors
    if (error.code === 'ECONNRESET' || error.code === 'ETIMEDOUT') {
      return {
        code: 'NETWORK_ERROR',
        message: 'Network connection error',
        isRetryable: true,
        suggestedDelay: 10000, // 10 seconds
        fallbackMessage: 'Connection issue detected. Retrying message delivery...'
      };
    }

    // Generic error
    return {
      code: 'UNKNOWN_ERROR',
      message: error.message || 'Unknown error occurred',
      isRetryable: false,
      fallbackMessage: 'Unable to deliver message at this time. Please try again later.'
    };
  }

  /**
   * Handle message delivery failure with appropriate fallback
   */
  private async handleDeliveryFailure(
    to: string,
    originalMessage: string,
    error: DeliveryError,
    attempts: number
  ): Promise<boolean> {
    logger.error('Message delivery failed', {
      to,
      errorCode: error.code,
      errorMessage: error.message,
      attempts,
      isRetryable: error.isRetryable
    });

    // Record delivery status
    const deliveryId = `${to}_${Date.now()}`;
    this.deliveryStatus.set(deliveryId, {
      status: this.getStatusFromError(error),
      error,
      attempts,
      timestamp: new Date()
    });

    // If fallback messages are enabled and we have a fallback message
    if (this.fallbackConfig.enableFallbackMessages && error.fallbackMessage) {
      try {
        // Wait for fallback delay
        await new Promise(resolve => setTimeout(resolve, this.fallbackConfig.fallbackDelay));
        
        // Try to send fallback message
        const fallbackResult = await this.sendFallbackMessage(to, error.fallbackMessage);
        
        if (fallbackResult) {
          logger.info('Fallback message sent successfully', {
            to,
            originalError: error.code,
            fallbackMessage: error.fallbackMessage
          });
          return true;
        }
      } catch (fallbackError) {
        logger.error('Fallback message also failed', {
          to,
          originalError: error.code,
          fallbackError: fallbackError instanceof Error ? fallbackError.message : 'Unknown error'
        });
      }
    }

    return false;
  }

  /**
   * Send a fallback message with simplified content
   */
  private async sendFallbackMessage(to: string, fallbackMessage: string): Promise<boolean> {
    try {
      const formattedPhone = this.formatPhoneNumber(to);
      if (!formattedPhone) {
        return false;
      }

      const messagePayload = {
        messaging_product: 'whatsapp',
        to: formattedPhone,
        type: 'text',
        text: {
          body: fallbackMessage
        }
      };

      const response = await this.sendMessage(messagePayload);
      return response.success;

    } catch (error) {
      logger.error('Fallback message sending failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
        to
      });
      return false;
    }
  }

  /**
   * Get delivery status from error
   */
  private getStatusFromError(error: DeliveryError): MessageDeliveryStatus['status'] {
    switch (error.code) {
      case 'RATE_LIMITED':
        return 'rate_limited';
      case 'MESSAGE_BLOCKED':
      case 'TEMPORARY_BLOCK':
        return 'blocked';
      case 'INVALID_RECIPIENT':
        return 'invalid_recipient';
      default:
        return 'failed';
    }
  }

  /**
   * Format phone number for WhatsApp API
   */
  private formatPhoneNumber(phoneNumber: string): string | null {
    try {
      // Remove all non-numeric characters
      const cleaned = phoneNumber.replace(/[^0-9]/g, '');
      
      // Validate length (10-15 digits for international numbers)
      if (cleaned.length < 10 || cleaned.length > 15) {
        return null;
      }

      return cleaned;

    } catch (error) {
      logger.error('Error formatting phone number', {
        error: error instanceof Error ? error.message : 'Unknown error',
        phoneNumber
      });
      return null;
      }
  }

  /**
   * Send message with enhanced error handling and retry logic
   */
  private async sendMessage(payload: any): Promise<{ success: boolean; messageId?: string; error?: string; deliveryStatus?: MessageDeliveryStatus }> {
    // Mock mode for testing when token is expired
    if (process.env.MOCK_WHATSAPP_RESPONSES === 'true' || process.env.USE_MOCK_WHATSAPP === 'true') {
      const mockMessageId = `mock-msg-${Date.now()}`;
      logger.info('Mock WhatsApp message sent', {
        messageId: mockMessageId,
        to: payload.to,
        type: payload.type || 'text'
      });
      
      return {
        success: true,
        messageId: mockMessageId,
        deliveryStatus: {
          messageId: mockMessageId,
          status: 'sent',
          attempts: 1,
          timestamp: new Date()
        }
      };
    }

    let attempts = 0;
    let lastError: DeliveryError | null = null;

    return this.retryWithBackoff(async () => {
      attempts++;
      await this.enforceRateLimit();
      
      try {
        const response = await this.client.post(
          `/${this.phoneNumberId}/messages`,
          payload
        );

        if (response.status === 200 && response.data.messages) {
          const messageId = response.data.messages[0].id;
          
          // Record successful delivery
          const deliveryStatus: MessageDeliveryStatus = {
            messageId,
            status: 'sent',
            attempts,
            timestamp: new Date()
          };

          logger.info('Message sent successfully', {
            messageId,
            to: payload.to,
            attempts
          });

          return {
            success: true,
            messageId,
            deliveryStatus
          };
        } else {
          throw new Error('Unexpected API response format');
        }
      } catch (error: any) {
        lastError = this.classifyError(error);
        
        // If this is the final attempt or error is not retryable, handle failure
        if (attempts >= this.retryConfig.maxAttempts || !lastError.isRetryable) {
          const deliveryStatus: MessageDeliveryStatus = {
            status: this.getStatusFromError(lastError),
            error: lastError,
            attempts,
            timestamp: new Date()
          };

          return {
            success: false,
            error: lastError.message,
            deliveryStatus
          };
        }

        // For retryable errors, throw to trigger retry
        throw error;
      }
    });
  }

  /**
   * Validate the WhatsApp access token by making a test API call
   */
  async validateAccessToken(): Promise<boolean> {
    try {
      logger.info('Validating WhatsApp access token');
      
      const response = await this.client.get(`/${config.whatsapp.phoneNumberId}`);
      
      if (response.status === 200 && response.data) {
        logger.info('WhatsApp access token is valid', {
          phoneNumber: response.data.display_phone_number,
          verifiedName: response.data.verified_name
        });
        return true;
      }
      
      return false;
    } catch (error: any) {
      logger.error('WhatsApp access token validation failed', {
        error: error?.message || 'Unknown error',
        status: error?.response?.status,
        data: error?.response?.data
      });
      return false;
    }
  }

  /**
   * Send a text message to a WhatsApp user with enhanced error handling
   */
  async sendTextMessage(to: string, message: string, options?: MessageFormattingOptions): Promise<MessageResult> {
    try {
      // Validate and format phone number
      const formattedPhone = this.formatPhoneNumber(to);
      
      if (!formattedPhone) {
        logger.error('Invalid phone number format', { to });
        return {
          success: false,
          error: 'Invalid phone number format'
        };
      }

      // Validate message content
      const validation = ResponseTemplatesService.validateMessageContent(message);
      if (!validation.isValid) {
        logger.warn('Message content validation failed', {
          issues: validation.issues,
          messageLength: message.length
        });
        
        // For severe validation issues, don't send the message
        if (validation.issues.some(issue => issue.includes('prohibited pattern'))) {
          return {
            success: false,
            error: 'Message content violates WhatsApp policies'
          };
        }
      }

      // Format message with length limits
      const formattedResponse = ResponseTemplatesService.formatMessage(message, options);
      
      // If message was split into chunks, send them sequentially
      if (formattedResponse.chunks && formattedResponse.chunks.length > 1) {
        logger.info('Sending message in multiple chunks', {
          totalChunks: formattedResponse.chunks.length,
          to: formattedPhone
        });

        let lastMessageId: string | undefined;
        let failedChunks = 0;
        
        for (let i = 0; i < formattedResponse.chunks.length; i++) {
          const chunk = formattedResponse.chunks[i];
          const result = await this.sendSingleMessageWithErrorHandling(formattedPhone, chunk, message);
          
          if (result.success) {
            lastMessageId = result.messageId;
          } else {
            failedChunks++;
            logger.error('Failed to send message chunk', {
              chunkIndex: i,
              totalChunks: formattedResponse.chunks.length,
              error: result.error
            });
            
            // If more than half the chunks fail, consider the whole message failed
            if (failedChunks > formattedResponse.chunks.length / 2) {
              return {
                success: false,
                error: `Failed to send ${failedChunks} out of ${formattedResponse.chunks.length} message chunks`
              };
            }
          }

          // Add small delay between chunks to avoid rate limiting
          if (i < formattedResponse.chunks.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 500));
          }
        }

        return {
          success: failedChunks === 0,
          messageId: lastMessageId,
          error: failedChunks > 0 ? `${failedChunks} chunks failed to send` : undefined
        };
      } else {
        // Send single message
        return await this.sendSingleMessageWithErrorHandling(formattedPhone, formattedResponse.message, message);
      }

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error sending text message', {
        error: errorMessage,
        to
      });
      return {
        success: false,
        error: errorMessage
      };
    }
  }

  /**
   * Send a single message with comprehensive error handling
   */
  private async sendSingleMessageWithErrorHandling(
    to: string, 
    message: string, 
    originalMessage: string
  ): Promise<MessageResult> {
    try {
      // Prepare message payload
      const messagePayload = {
        messaging_product: 'whatsapp',
        to,
        type: 'text',
        text: {
          body: message
        }
      };

      // Send message via WhatsApp API
      const response = await this.sendMessage(messagePayload);

      if (response.success) {
        logger.debug('Single message sent successfully', {
          to,
          messageId: response.messageId,
          messageLength: message.length
        });
        
        return {
          success: true,
          messageId: response.messageId
        };
      } else {
        // Handle delivery failure
        if (response.deliveryStatus?.error) {
          const fallbackSent = await this.handleDeliveryFailure(
            to,
            originalMessage,
            response.deliveryStatus.error,
            response.deliveryStatus.attempts
          );

          if (fallbackSent) {
            return {
              success: true,
              messageId: 'fallback_message'
            };
          }
        }

        logger.error('Failed to send single message', {
          to,
          error: response.error,
          deliveryStatus: response.deliveryStatus
        });
        
        return {
          success: false,
          error: response.error
        };
      }

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error sending single message', {
        error: errorMessage,
        to
      });
      
      return {
        success: false,
        error: errorMessage
      };
    }
  }

  /**
   * Send a single message (legacy method for backward compatibility)
   */
  private async sendSingleMessage(to: string, message: string): Promise<boolean> {
    const result = await this.sendSingleMessageWithErrorHandling(to, message, message);
    return result.success;
  }

  /**
   * Send a template message (for structured responses)
   */
  async sendTemplateMessage(to: string, templateName: string, components?: any[]): Promise<boolean> {
    try {
      // Validate and format phone number
      const formattedPhone = this.formatPhoneNumber(to);
      
      if (!formattedPhone) {
        logger.error('Invalid phone number format for template message', { to });
        return false;
      }

      // Prepare template payload
      const templatePayload = {
        messaging_product: 'whatsapp',
        to: formattedPhone,
        type: 'template',
        template: {
          name: templateName,
          language: {
            code: 'en_US'
          },
          ...(components && { components })
        }
      };

      // Send template message via WhatsApp API
      const response = await this.sendMessage(templatePayload);

      if (response.success) {
        logger.info('Template message sent successfully', {
          to: formattedPhone,
          templateName,
          messageId: response.messageId
        });
        return true;
      } else {
        logger.error('Failed to send template message', {
          to: formattedPhone,
          templateName,
          error: response.error
        });
        return false;
      }

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error sending template message', {
        error: errorMessage,
        to,
        templateName
      });
      return false;
    }
  }

  /**
   * Send a media message (image, document, audio, video)
   */
  async sendMediaMessage(to: string, mediaType: 'image' | 'document' | 'audio' | 'video', mediaUrl: string, caption?: string): Promise<boolean> {
    try {
      // Validate and format phone number
      const formattedPhone = this.formatPhoneNumber(to);
      
      if (!formattedPhone) {
        logger.error('Invalid phone number format for media message', { to });
        return false;
      }

      // Prepare media payload
      const mediaPayload = {
        messaging_product: 'whatsapp',
        to: formattedPhone,
        type: mediaType,
        [mediaType]: {
          link: mediaUrl,
          ...(caption && { caption })
        }
      };

      // Send media message via WhatsApp API
      const response = await this.sendMessage(mediaPayload);

      if (response.success) {
        logger.info('Media message sent successfully', {
          to: formattedPhone,
          mediaType,
          messageId: response.messageId
        });
        return true;
      } else {
        logger.error('Failed to send media message', {
          to: formattedPhone,
          mediaType,
          error: response.error
        });
        return false;
      }

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error sending media message', {
        error: errorMessage,
        to,
        mediaType
      });
      return false;
    }
  }

  /**
   * Send an interactive message with buttons
   */
  async sendInteractiveMessage(to: string, bodyText: string, buttons: Array<{ id: string; title: string }>): Promise<boolean> {
    try {
      // Validate and format phone number
      const formattedPhone = this.formatPhoneNumber(to);
      
      if (!formattedPhone) {
        logger.error('Invalid phone number format for interactive message', { to });
        return false;
      }

      // Prepare interactive payload
      const interactivePayload = {
        messaging_product: 'whatsapp',
        to: formattedPhone,
        type: 'interactive',
        interactive: {
          type: 'button',
          body: {
            text: bodyText
          },
          action: {
            buttons: buttons.map(button => ({
              type: 'reply',
              reply: {
                id: button.id,
                title: button.title
              }
            }))
          }
        }
      };

      // Send interactive message via WhatsApp API
      const response = await this.sendMessage(interactivePayload);

      if (response.success) {
        logger.info('Interactive message sent successfully', {
          to: formattedPhone,
          buttonsCount: buttons.length,
          messageId: response.messageId
        });
        return true;
      } else {
        logger.error('Failed to send interactive message', {
          to: formattedPhone,
          error: response.error
        });
        return false;
      }

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error sending interactive message', {
        error: errorMessage,
        to
      });
      return false;
    }
  }

  /**
   * Mark a message as read
   */
  async markMessageAsRead(messageId: string): Promise<boolean> {
    try {
      const payload = {
        messaging_product: 'whatsapp',
        status: 'read',
        message_id: messageId
      };

      const response = await this.retryWithBackoff(async () => {
        await this.enforceRateLimit();
        return await this.client.post(`/${this.phoneNumberId}/messages`, payload);
      });

      return response.status === 200;
    } catch (error: any) {
      logger.error('Failed to mark message as read', {
        error: error?.message || 'Unknown error',
        messageId
      });
      return false;
    }
  }

  /**
   * Get message delivery status
   */
  async getMessageStatus(messageId: string): Promise<{ status: string; timestamp?: number } | null> {
    try {
      const response = await this.retryWithBackoff(async () => {
        await this.enforceRateLimit();
        return await this.client.get(`/${messageId}`);
      });

      if (response.status === 200 && response.data) {
        return {
          status: response.data.status,
          timestamp: response.data.timestamp
        };
      }

      return null;
    } catch (error: any) {
      logger.error('Failed to get message status', {
        error: error?.message || 'Unknown error',
        messageId
      });
      return null;
    }
  }

  /**
   * Send a formatted response template with enhanced error handling
   */
  async sendResponseTemplate(to: string, template: ResponseTemplate): Promise<MessageResult> {
    try {
      logger.info('Sending response template', {
        to,
        tone: template.tone,
        includesConversion: template.includesConversion,
        isFormatted: template.isFormatted
      });

      // If template has multiple chunks, send them
      if (template.chunks && template.chunks.length > 1) {
        let lastMessageId: string | undefined;
        let failedChunks = 0;
        
        for (let i = 0; i < template.chunks.length; i++) {
          const chunk = template.chunks[i];
          const result = await this.sendTextMessage(to, chunk);
          
          if (result.success) {
            lastMessageId = result.messageId;
          } else {
            failedChunks++;
            logger.error('Failed to send template chunk', {
              chunkIndex: i,
              totalChunks: template.chunks.length,
              error: result.error
            });
          }

          // Add delay between chunks
          if (i < template.chunks.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 800));
          }
        }
        
        return {
          success: failedChunks === 0,
          messageId: lastMessageId,
          error: failedChunks > 0 ? `${failedChunks} template chunks failed` : undefined
        };
      } else {
        return await this.sendTextMessage(to, template.message);
      }

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error sending response template', {
        error: errorMessage,
        to
      });
      return {
        success: false,
        error: errorMessage
      };
    }
  }

  /**
   * Send appointment confirmation with formatted template
   */
  async sendAppointmentConfirmation(
    to: string, 
    appointmentDetails: any, 
    customerName?: string
  ): Promise<MessageResult> {
    try {
      const template = ResponseTemplatesService.generateAppointmentConfirmation(
        appointmentDetails, 
        customerName
      );
      
      return await this.sendResponseTemplate(to, template);

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error sending appointment confirmation', {
        error: errorMessage,
        to
      });
      return {
        success: false,
        error: errorMessage
      };
    }
  }

  /**
   * Send appointment reminder with formatted template
   */
  async sendAppointmentReminder(
    to: string, 
    appointmentDetails: any, 
    customerName?: string,
    hoursUntil?: number
  ): Promise<MessageResult> {
    try {
      const template = ResponseTemplatesService.generateAppointmentReminder(
        appointmentDetails, 
        customerName,
        hoursUntil
      );
      
      return await this.sendResponseTemplate(to, template);

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error sending appointment reminder', {
        error: errorMessage,
        to
      });
      return {
        success: false,
        error: errorMessage
      };
    }
  }

  /**
   * Send call back confirmation with formatted template
   */
  async sendCallBackConfirmation(
    to: string, 
    callBackRequest: any, 
    estimatedCallTime?: string
  ): Promise<MessageResult> {
    try {
      const template = ResponseTemplatesService.generateCallBackConfirmation(
        callBackRequest, 
        estimatedCallTime
      );
      
      return await this.sendResponseTemplate(to, template);

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error sending call back confirmation', {
        error: errorMessage,
        to
      });
      return {
        success: false,
        error: errorMessage
      };
    }
  }

  /**
   * Send booking link with formatted instructions
   */
  async sendBookingLink(
    to: string, 
    bookingLink: string, 
    serviceType?: string, 
    customerName?: string
  ): Promise<MessageResult> {
    try {
      const template = ResponseTemplatesService.generateBookingLinkMessage(
        bookingLink, 
        serviceType, 
        customerName
      );
      
      return await this.sendResponseTemplate(to, template);

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error sending booking link', {
        error: errorMessage,
        to
      });
      return {
        success: false,
        error: errorMessage
      };
    }
  }

  /**
   * Send error message with appropriate formatting
   */
  async sendErrorMessage(
    to: string, 
    errorType: 'booking_failed' | 'callback_failed' | 'system_error' | 'rate_limit', 
    customerName?: string
  ): Promise<MessageResult> {
    try {
      const template = ResponseTemplatesService.generateErrorMessage(errorType, customerName);
      return await this.sendResponseTemplate(to, template);

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error sending error message', {
        error: errorMessage,
        to
      });
      return {
        success: false,
        error: errorMessage
      };
    }
  }

  /**
   * Get message delivery status
   */
  getDeliveryStatus(deliveryId: string): MessageDeliveryStatus | null {
    return this.deliveryStatus.get(deliveryId) || null;
  }

  /**
   * Get delivery statistics
   */
  getDeliveryStatistics(): {
    totalMessages: number;
    successfulMessages: number;
    failedMessages: number;
    rateLimitedMessages: number;
    blockedMessages: number;
    successRate: number;
  } {
    const statuses = Array.from(this.deliveryStatus.values());
    const total = statuses.length;
    const successful = statuses.filter(s => s.status === 'sent').length;
    const failed = statuses.filter(s => s.status === 'failed').length;
    const rateLimited = statuses.filter(s => s.status === 'rate_limited').length;
    const blocked = statuses.filter(s => s.status === 'blocked').length;

    return {
      totalMessages: total,
      successfulMessages: successful,
      failedMessages: failed,
      rateLimitedMessages: rateLimited,
      blockedMessages: blocked,
      successRate: total > 0 ? (successful / total) * 100 : 0
    };
  }

  /**
   * Clear old delivery status records
   */
  clearOldDeliveryStatus(olderThanHours: number = 24): void {
    const cutoffTime = new Date(Date.now() - (olderThanHours * 60 * 60 * 1000));
    
    for (const [key, status] of this.deliveryStatus.entries()) {
      if (status.timestamp < cutoffTime) {
        this.deliveryStatus.delete(key);
      }
    }

    logger.debug('Cleared old delivery status records', {
      cutoffTime,
      remainingRecords: this.deliveryStatus.size
    });
  }

  /**
   * Configure fallback message settings
   */
  configureFallbackMessages(config: Partial<FallbackMessageConfig>): void {
    this.fallbackConfig = { ...this.fallbackConfig, ...config };
    logger.info('Fallback message configuration updated', this.fallbackConfig);
  }

  /**
   * Test message delivery with error simulation
   */
  async testMessageDelivery(to: string, simulateError?: string): Promise<MessageResult> {
    if (simulateError) {
      logger.warn('Simulating message delivery error for testing', { simulateError, to });
      
      const simulatedError: DeliveryError = {
        code: simulateError,
        message: `Simulated error: ${simulateError}`,
        isRetryable: simulateError === 'RATE_LIMITED' || simulateError === 'SERVER_ERROR',
        fallbackMessage: 'This is a test fallback message.'
      };

      const fallbackSent = await this.handleDeliveryFailure(to, 'Test message', simulatedError, 1);
      
      return {
        success: fallbackSent,
        error: fallbackSent ? undefined : simulatedError.message
      };
    }

    return await this.sendTextMessage(to, 'Test message delivery - all systems operational! 🚀');
  }

  /**
   * Get rate limit status
   */
  getRateLimitStatus(): { requestsInLastSecond: number; requestsInLastMinute: number } {
    const now = Date.now();
    const requestsInLastSecond = this.rateLimitConfig.requestQueue.filter(
      req => now - req.timestamp < 1000
    ).length;
    const requestsInLastMinute = this.rateLimitConfig.requestQueue.filter(
      req => now - req.timestamp < 60000
    ).length;

    return {
      requestsInLastSecond,
      requestsInLastMinute
    };
  }

  /**
   * Get comprehensive service health status
   */
  getServiceHealthStatus() {
    const deliveryStats = this.getDeliveryStatistics();
    const rateLimitStatus = this.getRateLimitStatus();
    
    // Get most recent error
    const recentStatuses = Array.from(this.deliveryStatus.values())
      .filter(s => s.error)
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
    
    const lastError = recentStatuses[0]?.error;
    
    // Consider service healthy if success rate > 80% and not rate limited
    const isHealthy = deliveryStats.successRate > 80 && 
                     rateLimitStatus.requestsInLastSecond < this.rateLimitConfig.maxRequestsPerSecond * 0.8;

    return {
      isHealthy,
      rateLimitStatus,
      deliveryStats,
      lastError,
      uptime: process.uptime()
    };
  }

  /**
   * Send interactive button message
   * WhatsApp allows up to 3 buttons per message
   */
  async sendButtonMessage(
    to: string,
    bodyText: string,
    buttons: Array<{ id: string; title: string }>,
    footerText?: string
  ): Promise<MessageResult> {
    try {
      logger.info('Sending interactive button message', {
        to,
        buttonCount: buttons.length
      });

      // WhatsApp only allows max 3 buttons
      if (buttons.length > 3) {
        logger.warn('Too many buttons, truncating to 3', { count: buttons.length });
        buttons = buttons.slice(0, 3);
      }

      const payload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'interactive',
        interactive: {
          type: 'button',
          body: {
            text: bodyText
          },
          ...(footerText && {
            footer: {
              text: footerText
            }
          }),
          action: {
            buttons: buttons.map(btn => ({
              type: 'reply',
              reply: {
                id: btn.id,
                title: btn.title.substring(0, 20) // WhatsApp limit: 20 chars
              }
            }))
          }
        }
      };

      const response = await this.sendMessage(payload);

      if (response.success) {
        logger.info('Interactive button message sent successfully', {
          to,
          messageId: response.messageId
        });
      }

      return response;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error sending interactive button message', {
        error: errorMessage,
        to
      });

      // Fallback to text message with options
      const fallbackText = `${bodyText}\n\n${buttons.map((btn, i) => `${i + 1}. ${btn.title}`).join('\n')}`;
      return await this.sendTextMessage(to, fallbackText);
    }
  }
}

// Export singleton instance
export const whatsappService = new WhatsAppService();
