import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';
import { logger } from '../utils/logger';
import { config } from '../config';
import { CallBackRequest, ConversationState } from '../types';

/**
 * Notification Service
 * Handles SNS notifications for call back requests and other agent alerts
 */

export interface NotificationPayload {
  type: 'callback_request' | 'high_priority_lead' | 'system_alert';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  subject: string;
  message: string;
  metadata?: Record<string, any>;
}

export class NotificationService {
  private snsClient: SNSClient;
  private topicArn: string;

  constructor() {
    this.snsClient = new SNSClient({
      region: config.bedrock.region
    });
    this.topicArn = config.sns.topicArn;

    logger.info('Notification service initialized', {
      region: config.bedrock.region,
      topicArn: this.topicArn
    });
  }

  /**
   * Send call back request notification
   */
  async sendCallBackNotification(
    callBackRequest: CallBackRequest,
    conversationState: ConversationState
  ): Promise<boolean> {
    try {
      logger.info('Sending call back notification', {
        callBackId: callBackRequest.id,
        urgency: callBackRequest.urgency,
        customerName: callBackRequest.customerName
      });

      const notification = this.buildCallBackNotification(callBackRequest, conversationState);
      
      const success = await this.sendNotification(notification);
      
      if (success) {
        logger.info('Call back notification sent successfully', {
          callBackId: callBackRequest.id,
          urgency: callBackRequest.urgency
        });
      }

      return success;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error sending call back notification', {
        error: errorMessage,
        callBackId: callBackRequest.id
      });
      return false;
    }
  }

  /**
   * Send high priority lead notification
   */
  async sendHighPriorityLeadNotification(
    userId: string,
    reason: string,
    conversationState: ConversationState
  ): Promise<boolean> {
    try {
      logger.info('Sending high priority lead notification', {
        userId,
        reason
      });

      const notification: NotificationPayload = {
        type: 'high_priority_lead',
        priority: 'high',
        subject: `🔥 High Priority Lead Alert - ${conversationState.leadProfile?.name || 'Unknown Customer'}`,
        message: this.buildHighPriorityLeadMessage(userId, reason, conversationState),
        metadata: {
          userId,
          reason,
          leadStatus: conversationState.leadProfile?.leadStatus,
          messageCount: conversationState.context.length
        }
      };

      return await this.sendNotification(notification);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error sending high priority lead notification', {
        error: errorMessage,
        userId,
        reason
      });
      return false;
    }
  }

  /**
   * Send system alert notification
   */
  async sendSystemAlert(
    alertType: string,
    message: string,
    priority: 'low' | 'medium' | 'high' = 'medium'
  ): Promise<boolean> {
    try {
      const notification: NotificationPayload = {
        type: 'system_alert',
        priority,
        subject: `🚨 System Alert: ${alertType}`,
        message,
        metadata: {
          alertType,
          timestamp: new Date().toISOString()
        }
      };

      return await this.sendNotification(notification);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error sending system alert', {
        error: errorMessage,
        alertType
      });
      return false;
    }
  }

  /**
   * Send notification via SNS
   */
  private async sendNotification(notification: NotificationPayload): Promise<boolean> {
    try {
      const message = this.formatNotificationMessage(notification);
      
      const command = new PublishCommand({
        TopicArn: this.topicArn,
        Subject: notification.subject,
        Message: message,
        MessageAttributes: {
          'notification_type': {
            DataType: 'String',
            StringValue: notification.type
          },
          'priority': {
            DataType: 'String',
            StringValue: notification.priority
          },
          'business_name': {
            DataType: 'String',
            StringValue: config.businessName
          }
        }
      });

      const result = await this.snsClient.send(command);
      
      logger.info('SNS notification sent', {
        messageId: result.MessageId,
        type: notification.type,
        priority: notification.priority
      });

      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Failed to send SNS notification', {
        error: errorMessage,
        topicArn: this.topicArn,
        type: notification.type
      });
      return false;
    }
  }

  /**
   * Build call back notification
   */
  private buildCallBackNotification(
    callBackRequest: CallBackRequest,
    conversationState: ConversationState
  ): NotificationPayload {
    const urgencyEmoji = this.getUrgencyEmoji(callBackRequest.urgency);
    const customerName = callBackRequest.customerName || 'Unknown Customer';
    
    const subject = `${urgencyEmoji} Call Back Request - ${customerName}`;
    const message = this.buildCallBackMessage(callBackRequest, conversationState);

    return {
      type: 'callback_request',
      priority: callBackRequest.urgency === 'high' ? 'urgent' : 
                callBackRequest.urgency === 'medium' ? 'high' : 'medium',
      subject,
      message,
      metadata: {
        callBackId: callBackRequest.id,
        userId: callBackRequest.userId,
        urgency: callBackRequest.urgency,
        phoneNumber: callBackRequest.phoneNumber,
        preferredTime: callBackRequest.preferredTime,
        topic: callBackRequest.topic
      }
    };
  }

  /**
   * Build call back message content
   */
  private buildCallBackMessage(
    callBackRequest: CallBackRequest,
    conversationState: ConversationState
  ): string {
    const customerName = callBackRequest.customerName || 'Unknown Customer';
    const phoneNumber = callBackRequest.phoneNumber;
    const urgencyText = callBackRequest.urgency.toUpperCase();
    const timeText = callBackRequest.preferredTime;
    const topic = callBackRequest.topic;

    // Build conversation context
    const contextLines: string[] = [];
    
    if (conversationState.leadProfile) {
      const profile = conversationState.leadProfile;
      contextLines.push(`Lead Status: ${profile.leadStatus}`);
      
      if (profile.topics.length > 0) {
        contextLines.push(`Interests: ${profile.topics.join(', ')}`);
      }
      
      if (profile.businessInquiries.length > 0) {
        const recentInquiry = profile.businessInquiries[profile.businessInquiries.length - 1];
        contextLines.push(`Recent Question: ${recentInquiry.inquiry}`);
      }
    }

    // Build recent conversation
    const recentMessages = conversationState.context.slice(-4).map(msg => 
      `${msg.isUser ? 'Customer' : 'Assistant'}: ${msg.message}`
    ).join('\n');

    return `CALL BACK REQUEST - ${urgencyText} PRIORITY

Customer Details:
• Name: ${customerName}
• Phone: ${phoneNumber}
• Preferred Time: ${timeText}
• Topic: ${topic}

${contextLines.length > 0 ? `Lead Information:
${contextLines.map(line => `• ${line}`).join('\n')}

` : ''}Recent Conversation:
${recentMessages}

Action Required:
${callBackRequest.urgency === 'high' ? 
  '🚨 URGENT: Please call this customer within 1 hour' :
  callBackRequest.urgency === 'medium' ?
  '⏰ Please call this customer today' :
  '📞 Please call this customer within 24 hours'
}

WhatsApp Business: https://business.whatsapp.com/
Call Back ID: ${callBackRequest.id}`;
  }

  /**
   * Build high priority lead message
   */
  private buildHighPriorityLeadMessage(
    userId: string,
    reason: string,
    conversationState: ConversationState
  ): string {
    const customerName = conversationState.leadProfile?.name || 'Unknown Customer';
    const phoneNumber = userId;
    const messageCount = conversationState.context.length;

    return `HIGH PRIORITY LEAD ALERT

Customer Details:
• Name: ${customerName}
• Phone: ${phoneNumber}
• Reason: ${reason}
• Messages Exchanged: ${messageCount}
• Lead Status: ${conversationState.leadProfile?.leadStatus || 'Unknown'}

This customer requires immediate attention. Please review their conversation and consider reaching out directly.

WhatsApp Business: https://business.whatsapp.com/`;
  }

  /**
   * Format notification message for email
   */
  private formatNotificationMessage(notification: NotificationPayload): string {
    const timestamp = new Date().toLocaleString();
    const businessName = config.businessName;

    return `${notification.message}

---
${businessName} WhatsApp Assistant
${timestamp}
Priority: ${notification.priority.toUpperCase()}`;
  }

  /**
   * Get urgency emoji
   */
  private getUrgencyEmoji(urgency: string): string {
    switch (urgency) {
      case 'high': return '🚨';
      case 'medium': return '⏰';
      default: return '📞';
    }
  }

  /**
   * Test SNS connectivity
   */
  async testConnection(): Promise<boolean> {
    try {
      logger.info('Testing SNS connection');
      
      const testNotification: NotificationPayload = {
        type: 'system_alert',
        priority: 'low',
        subject: 'WhatsApp Assistant - Connection Test',
        message: `This is a test notification from ${config.businessName} WhatsApp Assistant.\n\nIf you receive this, the notification system is working correctly.`,
        metadata: {
          test: true,
          timestamp: new Date().toISOString()
        }
      };

      const success = await this.sendNotification(testNotification);
      
      logger.info('SNS connection test completed', { success });
      return success;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('SNS connection test failed', { error: errorMessage });
      return false;
    }
  }

  /**
   * Get notification statistics
   */
  getNotificationStats(): {
    topicArn: string;
    region: string;
    businessName: string;
  } {
    return {
      topicArn: this.topicArn,
      region: config.bedrock.region,
      businessName: config.businessName
    };
  }
}

// Export singleton instance
export const notificationService = new NotificationService();