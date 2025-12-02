import { logger } from '../utils/logger';
import { WhatsAppMessage, ConversationState, CallBackRequest, CallBackPreferences } from '../types';
import { generateId } from '../utils/crypto';
import { conversationStateService } from './conversation-state';
// import { leadManagementService } from './lead-management'; // Removed - using conversation-state instead

/**
 * Call Back Request Handler Service
 * Manages customer call back requests and preferences
 */

export interface CallBackAnalysis {
  isCallBackRequest: boolean;
  urgency: 'low' | 'medium' | 'high';
  preferredTime?: string;
  phoneNumber?: string;
  topic?: string;
  confidence: number;
}

export class CallBackHandlerService {
  
  /**
   * Analyze message for call back request
   */
  static analyzeCallBackRequest(
    message: WhatsAppMessage,
    conversationState: ConversationState
  ): CallBackAnalysis {
    const text = message.text.toLowerCase();
    
    logger.debug('Analyzing call back request', {
      from: message.from,
      messageLength: message.text.length
    });

    // Call back request patterns
    const callBackPatterns = [
      /\b(call back|call me|phone|ring|contact)\b/,
      /\b(speak|talk|discuss)\b.*\b(phone|call)\b/,
      /\b(someone.*call|agent.*call|representative.*call)\b/,
      /\b(callback|call-back)\b/,
      /\b(reach out|get in touch)\b/,
      /\b(phone number|contact number)\b/
    ];

    // Urgency patterns
    const urgencyPatterns = {
      high: [
        /\b(urgent|asap|immediately|right away|today|now)\b/,
        /\b(emergency|critical|important)\b/,
        /\b(need.*today|need.*now|need.*asap)\b/
      ],
      medium: [
        /\b(soon|quickly|this week|tomorrow)\b/,
        /\b(prefer.*today|would like.*soon)\b/,
        /\b(at your earliest|when possible)\b/
      ]
    };

    // Time preference patterns
    const timePatterns = [
      /\b(morning|afternoon|evening|night)\b/,
      /\b(\d{1,2}:\d{2}|\d{1,2}\s*(am|pm))\b/,
      /\b(before|after)\s*\d{1,2}/,
      /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/,
      /\b(weekday|weekend|business hours)\b/,
      /\b(today|tomorrow|this week|next week)\b/,
      /\b(between\s*\d{1,2}.*and\s*\d{1,2})\b/,
      /\b(anytime|any time|flexible)\b/
    ];

    // Phone number patterns
    const phonePatterns = [
      /\b(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/,
      /\b\d{10,15}\b/
    ];

    // Check for call back request
    const isCallBackRequest = callBackPatterns.some(pattern => pattern.test(text));
    
    if (!isCallBackRequest) {
      return {
        isCallBackRequest: false,
        urgency: 'low',
        confidence: 0
      };
    }

    // Determine urgency
    let urgency: 'low' | 'medium' | 'high' = 'low';
    if (urgencyPatterns.high.some(pattern => pattern.test(text))) {
      urgency = 'high';
    } else if (urgencyPatterns.medium.some(pattern => pattern.test(text))) {
      urgency = 'medium';
    }

    // Extract time preference
    const timeMatch = timePatterns.find(pattern => pattern.test(text));
    const preferredTime = timeMatch ? text.match(timeMatch)?.[0] : undefined;

    // Extract phone number
    const phoneMatch = phonePatterns.find(pattern => pattern.test(text));
    const phoneNumber = phoneMatch ? text.match(phoneMatch)?.[0] : undefined;

    // Extract topic/context
    const topic = this.extractCallBackTopic(message.text, conversationState);

    // Calculate confidence
    const confidence = this.calculateCallBackConfidence(text, urgency, preferredTime, phoneNumber);

    return {
      isCallBackRequest: true,
      urgency,
      preferredTime,
      phoneNumber,
      topic,
      confidence
    };
  }

  /**
   * Check if message contains time preference for existing callback request
   */
  static extractTimePreference(messageText: string): {
    hasTimeInfo: boolean;
    preferredTime?: string;
    preferredDate?: string;
    timeDetails?: string;
  } {
    const text = messageText.toLowerCase();
    
    // Enhanced time patterns
    const timePatterns = {
      time: [
        /\b(\d{1,2}:\d{2}\s*(am|pm)?)\b/,
        /\b(\d{1,2}\s*(am|pm))\b/,
        /\b(morning|afternoon|evening|night)\b/,
        /\b(between\s*\d{1,2}.*and\s*\d{1,2})\b/,
        /\b(before|after)\s*\d{1,2}/,
        /\b(business hours|office hours)\b/,
        /\b(anytime|any time|flexible)\b/
      ],
      date: [
        /\b(today|tomorrow)\b/,
        /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/,
        /\b(this week|next week|this month)\b/,
        /\b(weekday|weekend)\b/,
        /\b(\d{1,2}\/\d{1,2}|\d{1,2}-\d{1,2})\b/
      ]
    };

    let preferredTime: string | undefined;
    let preferredDate: string | undefined;
    let hasTimeInfo = false;

    // Extract time
    for (const pattern of timePatterns.time) {
      const match = text.match(pattern);
      if (match) {
        preferredTime = match[0];
        hasTimeInfo = true;
        break;
      }
    }

    // Extract date
    for (const pattern of timePatterns.date) {
      const match = text.match(pattern);
      if (match) {
        preferredDate = match[0];
        hasTimeInfo = true;
        break;
      }
    }

    // Combine time and date info
    let timeDetails: string | undefined;
    if (preferredTime && preferredDate) {
      timeDetails = `${preferredDate} ${preferredTime}`;
    } else if (preferredTime) {
      timeDetails = preferredTime;
    } else if (preferredDate) {
      timeDetails = preferredDate;
    }

    return {
      hasTimeInfo,
      preferredTime,
      preferredDate,
      timeDetails
    };
  }

  /**
   * Handle call back request
   */
  static async handleCallBackRequest(
    message: WhatsAppMessage,
    conversationState: ConversationState,
    analysis: CallBackAnalysis
  ): Promise<{
    response: string;
    callBackCreated: boolean;
    callBackId?: string;
    needsTimeInfo?: boolean;
  }> {
    try {
      logger.info('Handling call back request', {
        from: message.from,
        urgency: analysis.urgency,
        confidence: analysis.confidence
      });

      // Create call back preferences immediately - no need to ask for time
      // Default to "as soon as possible" if no time specified
      const timeInfo = this.extractTimePreference(message.text);
      
      const preferences: CallBackPreferences = {
        preferredTime: timeInfo.timeDetails || analysis.preferredTime || 'as soon as possible',
        phoneNumber: analysis.phoneNumber || message.from,
        urgency: analysis.urgency,
        topic: analysis.topic || 'General inquiry'
      };

      // Create call back request
      const callBackRequest = await this.createCallBackRequest(
        message.from,
        preferences,
        conversationState
      );

      if (!callBackRequest) {
        return {
          response: "I'd be happy to arrange a call back for you, but I'm having trouble processing your request right now. Please try again or contact us directly.",
          callBackCreated: false
        };
      }

      // Update lead status
      await conversationStateService.updateLeadStatus(
        message.from, 
        'high_priority', 
        'Call back requested'
      );

      // Generate response
      const response = this.generateCallBackResponse(
        callBackRequest,
        conversationState.leadProfile?.name
      );

      return {
        response,
        callBackCreated: true,
        callBackId: callBackRequest.id
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error handling call back request', {
        error: errorMessage,
        from: message.from
      });

      return {
        response: "I understand you'd like a call back. Let me connect you with our team. Someone will reach out to you shortly.",
        callBackCreated: false
      };
    }
  }

  /**
   * Create call back request
   */
  private static async createCallBackRequest(
    userId: string,
    preferences: CallBackPreferences,
    conversationState: ConversationState
  ): Promise<CallBackRequest | null> {
    try {
      const callBackRequest: CallBackRequest = {
        id: generateId(),
        userId,
        customerName: conversationState.leadProfile?.name || 'Unknown',
        phoneNumber: preferences.phoneNumber,
        preferredTime: preferences.preferredTime,
        topic: preferences.topic,
        urgency: preferences.urgency,
        status: 'pending',
        createdAt: new Date().toISOString() as any // Convert to ISO string for DynamoDB
      };

      // Store in conversation state
      if (conversationState.leadProfile) {
        conversationState.leadProfile.callBackRequests.push(callBackRequest);
        await conversationStateService.updateConversationState(conversationState);
      }

      // Also store in lead management
      const lead = await conversationStateService.getLeadByPhoneNumber(userId);
      if (lead) {
        const updatedRequests = [...(lead.callBackRequests || []), callBackRequest];
        // Update lead with new callback request (this would need to be implemented in lead management)
      }

      logger.info('Call back request created', {
        callBackId: callBackRequest.id,
        userId,
        urgency: callBackRequest.urgency
      });

      return callBackRequest;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error creating call back request', {
        error: errorMessage,
        userId
      });
      return null;
    }
  }

  /**
   * Extract call back topic from message and context
   */
  private static extractCallBackTopic(
    messageText: string,
    conversationState: ConversationState
  ): string {
    // Use recent conversation topics
    if (conversationState.leadProfile?.topics.length) {
      const recentTopic = conversationState.leadProfile.topics[conversationState.leadProfile.topics.length - 1];
      return `Discussion about ${recentTopic}`;
    }

    // Use business inquiries
    if (conversationState.leadProfile?.businessInquiries.length) {
      const recentInquiry = conversationState.leadProfile.businessInquiries[conversationState.leadProfile.businessInquiries.length - 1];
      return recentInquiry.inquiry.substring(0, 100);
    }

    // Extract from current message
    const topicKeywords = [
      'pricing', 'cost', 'service', 'product', 'solution', 'help', 'support',
      'question', 'information', 'details', 'consultation', 'demo'
    ];

    const lowerText = messageText.toLowerCase();
    const foundKeyword = topicKeywords.find(keyword => lowerText.includes(keyword));
    
    if (foundKeyword) {
      return `Question about ${foundKeyword}`;
    }

    return 'General inquiry';
  }

  /**
   * Calculate confidence score for call back detection
   */
  private static calculateCallBackConfidence(
    text: string,
    urgency: string,
    preferredTime?: string,
    phoneNumber?: string
  ): number {
    let confidence = 0.6; // Base confidence for detected call back request

    // Boost confidence based on explicit call back language
    const explicitPatterns = [
      /\bcall back\b/, /\bcallback\b/, /\bcall me\b/, /\bphone me\b/
    ];
    if (explicitPatterns.some(pattern => pattern.test(text))) {
      confidence += 0.2;
    }

    // Boost confidence based on urgency
    if (urgency === 'high') {
      confidence += 0.15;
    } else if (urgency === 'medium') {
      confidence += 0.1;
    }

    // Boost confidence if time preference is specified
    if (preferredTime) {
      confidence += 0.1;
    }

    // Boost confidence if phone number is provided
    if (phoneNumber) {
      confidence += 0.05;
    }

    return Math.min(confidence, 1.0);
  }

  /**
   * Generate call back response message
   */
  private static generateCallBackResponse(
    callBackRequest: CallBackRequest,
    customerName?: string
  ): string {
    const namePrefix = customerName ? `${customerName}, ` : '';
    
    // Simple, short confirmation message
    return `${namePrefix}Great! Our agent will call you soon. 📞`;
  }

  /**
   * Get urgency text for responses
   */
  private static getUrgencyText(urgency: string): string {
    switch (urgency) {
      case 'high': return 'as soon as possible';
      case 'medium': return 'soon';
      default: return 'at your convenience';
    }
  }

  /**
   * Get time text for responses
   */
  private static getTimeText(preferredTime: string): string {
    if (preferredTime === 'business hours') {
      return 'during business hours';
    }
    
    if (preferredTime.includes('morning')) {
      return 'in the morning';
    }
    
    if (preferredTime.includes('afternoon')) {
      return 'in the afternoon';
    }
    
    if (preferredTime.includes('evening')) {
      return 'in the evening';
    }
    
    return `at your preferred time (${preferredTime})`;
  }

  /**
   * Get call back request statistics
   */
  static getCallBackStats(callBackRequests: CallBackRequest[]): {
    total: number;
    pending: number;
    completed: number;
    byUrgency: Record<string, number>;
  } {
    const stats = {
      total: callBackRequests.length,
      pending: callBackRequests.filter(req => req.status === 'pending').length,
      completed: callBackRequests.filter(req => req.status === 'completed').length,
      byUrgency: {
        high: callBackRequests.filter(req => req.urgency === 'high').length,
        medium: callBackRequests.filter(req => req.urgency === 'medium').length,
        low: callBackRequests.filter(req => req.urgency === 'low').length
      }
    };

    return stats;
  }
}

export const callBackHandler = CallBackHandlerService;