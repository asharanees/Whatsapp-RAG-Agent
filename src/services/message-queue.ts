// SQS imports removed for MVP - using in-memory queue with setTimeout
import { logger } from '../utils/logger';
import { config } from '../config';
import { WhatsAppMessage } from '../types';
import { generateId } from '../utils/crypto';

/**
 * Message Queue Service
 * Handles message queuing and retry logic for failed processing
 */

export interface QueuedMessage {
  id: string;
  originalMessage: WhatsAppMessage;
  processingAttempts: number;
  maxAttempts: number;
  nextRetryTime: Date;
  errorHistory: Array<{
    attempt: number;
    error: string;
    timestamp: Date;
  }>;
  priority: 'low' | 'medium' | 'high';
  queuedAt: Date;
}

export class MessageQueueService {
  private queueUrl: string;
  private maxRetryAttempts: number = 3;
  private baseRetryDelay: number = 1000; // 1 second
  private maxRetryDelay: number = 30000; // 30 seconds
  private messageProcessor?: (message: WhatsAppMessage) => Promise<boolean>;

  constructor() {
    // For MVP, we'll use in-memory queue with setTimeout
    // In production, you'd want to use actual SQS
    this.queueUrl = `${config.businessName}-whatsapp-message-queue`;
  }

  /**
   * Set the message processor callback to avoid circular dependency
   */
  setMessageProcessor(processor: (message: WhatsAppMessage) => Promise<boolean>): void {
    this.messageProcessor = processor;
  }

  /**
   * Add message to retry queue
   */
  async queueMessageForRetry(
    message: WhatsAppMessage,
    error: string,
    priority: 'low' | 'medium' | 'high' = 'medium'
  ): Promise<boolean> {
    try {
      const queuedMessage: QueuedMessage = {
        id: generateId(),
        originalMessage: message,
        processingAttempts: 1,
        maxAttempts: this.maxRetryAttempts,
        nextRetryTime: this.calculateNextRetryTime(1),
        errorHistory: [{
          attempt: 1,
          error,
          timestamp: new Date()
        }],
        priority,
        queuedAt: new Date()
      };

      // For MVP, we'll use a simple in-memory approach with setTimeout
      // In production, use actual SQS
      await this.scheduleRetry(queuedMessage);

      logger.info('Message queued for retry', {
        messageId: message.messageId,
        from: message.from,
        error: error.substring(0, 100),
        priority,
        nextRetryTime: queuedMessage.nextRetryTime
      });

      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error queuing message for retry', {
        error: errorMessage,
        messageId: message.messageId,
        from: message.from
      });
      return false;
    }
  }

  /**
   * Schedule retry for a queued message
   */
  private async scheduleRetry(queuedMessage: QueuedMessage): Promise<void> {
    const delay = queuedMessage.nextRetryTime.getTime() - Date.now();
    
    if (delay > 0) {
      setTimeout(async () => {
        await this.processRetryMessage(queuedMessage);
      }, delay);
    } else {
      // Process immediately if delay has passed
      await this.processRetryMessage(queuedMessage);
    }
  }

  /**
   * Process a retry message
   */
  private async processRetryMessage(queuedMessage: QueuedMessage): Promise<void> {
    try {
      logger.info('Processing retry message', {
        messageId: queuedMessage.originalMessage.messageId,
        attempt: queuedMessage.processingAttempts + 1,
        maxAttempts: queuedMessage.maxAttempts
      });

      // Use the injected message processor to avoid circular dependency
      if (!this.messageProcessor) {
        logger.error('Message processor not set - cannot retry message', {
          messageId: queuedMessage.originalMessage.messageId
        });
        await this.handleFailedMessage(queuedMessage);
        return;
      }
      
      // Attempt to process the message
      const success = await this.messageProcessor(queuedMessage.originalMessage);

      if (success) {
        logger.info('Retry message processed successfully', {
          messageId: queuedMessage.originalMessage.messageId,
          totalAttempts: queuedMessage.processingAttempts + 1
        });
        return;
      }

      // Processing failed - check if we should retry again
      queuedMessage.processingAttempts++;
      
      if (queuedMessage.processingAttempts >= queuedMessage.maxAttempts) {
        logger.error('Message retry limit exceeded', {
          messageId: queuedMessage.originalMessage.messageId,
          totalAttempts: queuedMessage.processingAttempts,
          errorHistory: queuedMessage.errorHistory
        });
        
        await this.handleFailedMessage(queuedMessage);
        return;
      }

      // Schedule another retry
      queuedMessage.nextRetryTime = this.calculateNextRetryTime(queuedMessage.processingAttempts);
      queuedMessage.errorHistory.push({
        attempt: queuedMessage.processingAttempts,
        error: 'Processing failed on retry',
        timestamp: new Date()
      });

      await this.scheduleRetry(queuedMessage);

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error in retry processing', {
        error: errorMessage,
        messageId: queuedMessage.originalMessage.messageId
      });

      // Add error to history and potentially retry
      queuedMessage.errorHistory.push({
        attempt: queuedMessage.processingAttempts,
        error: errorMessage,
        timestamp: new Date()
      });

      if (queuedMessage.processingAttempts < queuedMessage.maxAttempts) {
        queuedMessage.processingAttempts++;
        queuedMessage.nextRetryTime = this.calculateNextRetryTime(queuedMessage.processingAttempts);
        await this.scheduleRetry(queuedMessage);
      } else {
        await this.handleFailedMessage(queuedMessage);
      }
    }
  }

  /**
   * Calculate next retry time using exponential backoff
   */
  private calculateNextRetryTime(attemptNumber: number): Date {
    const delay = Math.min(
      this.baseRetryDelay * Math.pow(2, attemptNumber - 1),
      this.maxRetryDelay
    );
    
    // Add some jitter to prevent thundering herd
    const jitter = Math.random() * 1000;
    
    return new Date(Date.now() + delay + jitter);
  }

  /**
   * Handle permanently failed messages
   */
  private async handleFailedMessage(queuedMessage: QueuedMessage): Promise<void> {
    try {
      logger.error('Message permanently failed', {
        messageId: queuedMessage.originalMessage.messageId,
        from: queuedMessage.originalMessage.from,
        totalAttempts: queuedMessage.processingAttempts,
        errorHistory: queuedMessage.errorHistory
      });

      // Send error response to user
      await this.sendFailureNotification(queuedMessage.originalMessage);

      // Store failed message for analysis (optional)
      await this.storeFailedMessage(queuedMessage);

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error handling failed message', {
        error: errorMessage,
        messageId: queuedMessage.originalMessage.messageId
      });
    }
  }

  /**
   * Send failure notification to user
   */
  private async sendFailureNotification(message: WhatsAppMessage): Promise<void> {
    try {
      const { whatsappService } = await import('./whatsapp');
      
      const failureMessage = "I apologize, but I'm having trouble processing your message right now. Please try again in a few minutes, or contact our support team if the issue persists.";
      
      await whatsappService.sendTextMessage(message.from, failureMessage);
      
      logger.info('Failure notification sent', { to: message.from });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Failed to send failure notification', {
        error: errorMessage,
        to: message.from
      });
    }
  }

  /**
   * Store failed message for analysis
   */
  private async storeFailedMessage(queuedMessage: QueuedMessage): Promise<void> {
    try {
      // In a production system, you might want to store failed messages
      // in a separate DynamoDB table for analysis
      logger.info('Failed message stored for analysis', {
        messageId: queuedMessage.originalMessage.messageId,
        errorCount: queuedMessage.errorHistory.length
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error storing failed message', {
        error: errorMessage,
        messageId: queuedMessage.originalMessage.messageId
      });
    }
  }

  /**
   * Get queue statistics
   */
  getQueueStats(): {
    queueName: string;
    maxRetryAttempts: number;
    baseRetryDelay: number;
    maxRetryDelay: number;
  } {
    return {
      queueName: this.queueUrl,
      maxRetryAttempts: this.maxRetryAttempts,
      baseRetryDelay: this.baseRetryDelay,
      maxRetryDelay: this.maxRetryDelay
    };
  }

  /**
   * Update retry configuration
   */
  updateRetryConfig(config: {
    maxRetryAttempts?: number;
    baseRetryDelay?: number;
    maxRetryDelay?: number;
  }): void {
    if (config.maxRetryAttempts !== undefined) {
      this.maxRetryAttempts = config.maxRetryAttempts;
    }
    if (config.baseRetryDelay !== undefined) {
      this.baseRetryDelay = config.baseRetryDelay;
    }
    if (config.maxRetryDelay !== undefined) {
      this.maxRetryDelay = config.maxRetryDelay;
    }

    logger.info('Retry configuration updated', {
      maxRetryAttempts: this.maxRetryAttempts,
      baseRetryDelay: this.baseRetryDelay,
      maxRetryDelay: this.maxRetryDelay
    });
  }
}

// Export singleton instance
export const messageQueueService = new MessageQueueService();