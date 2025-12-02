import { logger } from '../utils/logger';
import { ConversionAnalysis } from './conversion-detector';
import { ConversationState, CallBackRequest } from '../types';

/**
 * Response Templates Service
 * Generates persuasive, personalized response templates for different scenarios
 * Handles message formatting, length limits, and various response types
 */

export interface ResponseTemplate {
  message: string;
  tone: 'friendly' | 'professional' | 'urgent' | 'consultative';
  includesConversion: boolean;
  conversionType?: 'callback' | 'appointment' | 'both';
  isFormatted?: boolean;
  chunks?: string[];
}

export interface AppointmentDetails {
  type: string;
  date?: string;
  time?: string;
  duration?: string;
  location?: string;
  bookingLink?: string;
  confirmationId?: string;
}

export interface MessageFormattingOptions {
  maxLength?: number;
  preserveFormatting?: boolean;
  splitOnSentences?: boolean;
  addEllipsis?: boolean;
}

export class ResponseTemplatesService {
  
  /**
   * Generate conversion response based on analysis
   */
  static generateConversionResponse(
    analysis: ConversionAnalysis,
    conversationState: ConversationState,
    baseResponse?: string
  ): ResponseTemplate {
    const customerName = conversationState.leadProfile?.name;
    const namePrefix = customerName ? `${customerName}, ` : '';
    
    logger.debug('Generating conversion response', {
      recommendedType: analysis.recommendedType,
      urgency: analysis.urgency,
      confidence: analysis.confidence,
      hasCustomerName: !!customerName
    });

    // Build the conversion message
    let conversionMessage = this.buildConversionMessage(analysis, namePrefix);
    
    // Combine with base response if provided
    let fullMessage = baseResponse ? 
      `${baseResponse}\n\n${conversionMessage}` : 
      conversionMessage;

    // Determine tone based on analysis
    const tone = this.determineTone(analysis);

    return {
      message: fullMessage,
      tone,
      includesConversion: true,
      conversionType: analysis.recommendedType
    };
  }

  /**
   * Generate greeting response for new users
   */
  static generateGreetingResponse(isNewUser: boolean, customerName?: string): ResponseTemplate {
    const namePrefix = customerName ? `${customerName}! ` : '';
    
    if (isNewUser) {
      const greetings = [
        `Hello! 👋 Welcome! I'm your AI assistant and I'm here to help you. What's your name?`,
        `Hi there! 😊 I'm excited to assist you today. Could you please tell me your name?`,
        `Welcome! I'm your personal AI assistant. To get started, what should I call you?`,
        `Hello! I'm here to help you with any questions you have. What's your name so I can assist you better?`
      ];
      
      return {
        message: greetings[Math.floor(Math.random() * greetings.length)],
        tone: 'friendly',
        includesConversion: false
      };
    } else {
      const returningGreetings = [
        `Hello again, ${namePrefix}How can I help you today?`,
        `Hi ${namePrefix}What can I assist you with?`,
        `Welcome back, ${namePrefix}How may I help you?`,
        `Hello ${namePrefix}I'm here to help. What do you need?`
      ];
      
      return {
        message: returningGreetings[Math.floor(Math.random() * returningGreetings.length)],
        tone: 'friendly',
        includesConversion: false
      };
    }
  }

  /**
   * Generate lead capture response
   */
  static generateLeadCaptureResponse(
    hasName: boolean, 
    extractedName?: string,
    customerName?: string
  ): ResponseTemplate {
    if (extractedName) {
      // Name was successfully extracted
      const confirmations = [
        `Nice to meet you, ${extractedName}! 😊 I'm here to help you with any questions or information you need. What can I assist you with today?`,
        `Hello ${extractedName}! Thanks for introducing yourself. How can I help you today?`,
        `Great to meet you, ${extractedName}! I'm your AI assistant and I'm ready to help. What would you like to know?`,
        `Hi ${extractedName}! 👋 I'm glad you're here. What can I help you with today?`
      ];
      
      return {
        message: confirmations[Math.floor(Math.random() * confirmations.length)],
        tone: 'friendly',
        includesConversion: false
      };
    } else if (!hasName) {
      // Need to ask for name
      const namePrompts = [
        "I'd love to help you! Could you please share your name with me? Just type something like 'My name is John' or simply 'Sarah'.",
        "To provide you with better assistance, what's your name? You can just type your first name.",
        "I want to make sure I can help you properly. What should I call you? Please share your name.",
        "Let's get acquainted! What's your name? Just type it and I'll remember it for our conversation."
      ];
      
      return {
        message: namePrompts[Math.floor(Math.random() * namePrompts.length)],
        tone: 'friendly',
        includesConversion: false
      };
    } else {
      // Already have name, continue conversation
      const continuations = [
        `Thanks! How can I help you today?`,
        `Perfect! What can I assist you with?`,
        `Great! What would you like to know?`,
        `Excellent! How may I help you?`
      ];
      
      return {
        message: continuations[Math.floor(Math.random() * continuations.length)],
        tone: 'professional',
        includesConversion: false
      };
    }
  }

  /**
   * Generate unsupported message response
   */
  static generateUnsupportedMessageResponse(messageType: string): ResponseTemplate {
    const responses = {
      image: "I can see you sent an image! While I can't process images yet, I'm here to help with any questions you have. Please feel free to describe what you need assistance with.",
      document: "Thanks for sharing that document! I'm not able to process files at the moment, but I'd be happy to help if you can tell me what you need assistance with.",
      audio: "I received your voice message! I can't process audio yet, but please feel free to type your question and I'll be glad to help.",
      video: "I can see you shared a video! While I can't view videos, I'm here to help with any questions you have. Please type what you need assistance with."
    };

    const defaultResponse = "I received your message, but I can only process text messages at the moment. Please type your question and I'll be happy to help!";
    
    return {
      message: responses[messageType as keyof typeof responses] || defaultResponse,
      tone: 'friendly',
      includesConversion: false
    };
  }

  /**
   * Generate fallback response when RAG fails
   */
  static generateFallbackResponse(customerName?: string, includeConversion: boolean = true): ResponseTemplate {
    const namePrefix = customerName ? `${customerName}, ` : '';
    
    const fallbackResponses = [
      `${namePrefix}I'd be happy to help you with that! Let me connect you with someone who can provide detailed information about your question.`,
      `${namePrefix}That's a great question! While I'm gathering the specific details, would you like to schedule a consultation to discuss this further?`,
      `${namePrefix}I want to make sure I give you the most accurate information. Would you prefer to speak with one of our specialists about this?`,
      `${namePrefix}Thank you for your question! To provide you with the best possible answer, I'd recommend speaking with our team directly.`
    ];

    const baseMessage = fallbackResponses[Math.floor(Math.random() * fallbackResponses.length)];
    
    if (includeConversion) {
      return {
        message: baseMessage,
        tone: 'consultative',
        includesConversion: true,
        conversionType: 'callback'
      };
    } else {
      return {
        message: baseMessage,
        tone: 'professional',
        includesConversion: false
      };
    }
  }

  /**
   * Build conversion message based on analysis
   */
  private static buildConversionMessage(analysis: ConversionAnalysis, namePrefix: string): string {
    const { recommendedType, urgency, signals } = analysis;

    const hasUrgency = signals.some(s => s.type === 'urgency');
    const hasPricing = signals.some(s => s.type === 'pricing');
    const hasDecision = signals.some(s => s.type === 'decision');
    const hasComparison = signals.some(s => s.type === 'comparison');
    const hasObjection = signals.some(s => s.type === 'objection');

    // Handle objections first
    if (hasObjection) {
      return this.buildObjectionHandlingMessage(namePrefix, recommendedType);
    }

    // Build message based on type and context
    if (recommendedType === 'both') {
      return this.buildBothOptionsMessage(namePrefix, hasUrgency, hasDecision, hasPricing);
    } else if (recommendedType === 'callback') {
      return this.buildCallbackMessage(namePrefix, hasUrgency, hasPricing, hasComparison);
    } else { // appointment
      return this.buildAppointmentMessage(namePrefix, hasDecision, hasComparison);
    }
  }

  /**
   * Build message offering both callback and appointment
   */
  private static buildBothOptionsMessage(
    namePrefix: string, 
    hasUrgency: boolean, 
    hasDecision: boolean, 
    hasPricing: boolean
  ): string {
    if (hasUrgency) {
      return `${namePrefix}I can see this is urgent for you. I have two options to help you quickly:\n\n📅 **Option 1: Book Online** - Schedule a consultation at your convenience\n📞 **Option 2: Call Back** - I'll arrange for someone to call you back today\n\nWhich would you prefer?`;
    } else if (hasDecision) {
      return `${namePrefix}It sounds like you're ready to move forward! I can help you in two ways:\n\n📅 **Option 1: Book Consultation** - Schedule online to finalize everything\n📞 **Option 2: Call Back** - Have someone call you to discuss next steps\n\nWhat works better for you?`;
    } else if (hasPricing) {
      return `${namePrefix}For detailed pricing and personalized quotes, I have two great options:\n\n📅 **Option 1: Book Consultation** - Schedule online for a detailed discussion\n📞 **Option 2: Call Back** - Have our pricing specialist call you\n\nWhich would you prefer?`;
    } else {
      return `${namePrefix}I'd love to help you further! Here are two convenient options:\n\n📅 **Option 1: Book Online** - Schedule a consultation at your convenience\n📞 **Option 2: Call Back** - Have someone call you to discuss this\n\nWhat works best for you?`;
    }
  }

  /**
   * Build callback-focused message
   */
  private static buildCallbackMessage(
    namePrefix: string, 
    hasUrgency: boolean, 
    hasPricing: boolean, 
    hasComparison: boolean
  ): string {
    if (hasUrgency) {
      return `${namePrefix}I understand this is urgent. Let me have someone call you back as soon as possible to help you with this.`;
    } else if (hasPricing) {
      return `${namePrefix}For detailed pricing information, I'd recommend speaking with one of our specialists. Would you like someone to call you back?`;
    } else if (hasComparison) {
      return `${namePrefix}To help you compare all your options properly, would you like one of our experts to call you back and walk through everything?`;
    } else {
      return `${namePrefix}Would you like someone to call you back to discuss this further?`;
    }
  }

  /**
   * Build appointment-focused message
   */
  private static buildAppointmentMessage(
    namePrefix: string, 
    hasDecision: boolean, 
    hasComparison: boolean
  ): string {
    if (hasDecision) {
      return `${namePrefix}It sounds like you're ready to get started! Would you like to schedule a consultation to discuss the next steps?`;
    } else if (hasComparison) {
      return `${namePrefix}To help you make the best decision, would you like to schedule a consultation where we can compare all your options in detail?`;
    } else {
      return `${namePrefix}Would you like to schedule a consultation to explore this in more detail?`;
    }
  }

  /**
   * Build objection handling message
   */
  private static buildObjectionHandlingMessage(namePrefix: string, recommendedType: string): string {
    const objectionResponses = [
      `${namePrefix}I understand you might have some concerns. That's completely normal! Would you like to discuss these with one of our specialists who can address all your questions?`,
      `${namePrefix}I can see you're being thoughtful about this decision. Would you like to schedule a consultation where we can address any concerns you might have?`,
      `${namePrefix}It's great that you're asking the right questions! Would you prefer someone to call you back to discuss your concerns, or would you like to schedule a consultation?`
    ];

    return objectionResponses[Math.floor(Math.random() * objectionResponses.length)];
  }

  /**
   * Determine tone based on conversion analysis
   */
  private static determineTone(analysis: ConversionAnalysis): 'friendly' | 'professional' | 'urgent' | 'consultative' {
    const { urgency, signals, confidence } = analysis;

    const hasUrgency = signals.some(s => s.type === 'urgency');
    const hasObjection = signals.some(s => s.type === 'objection');
    const hasDecision = signals.some(s => s.type === 'decision');

    if (hasUrgency || urgency === 'high') {
      return 'urgent';
    } else if (hasObjection || confidence < 0.5) {
      return 'consultative';
    } else if (hasDecision || confidence > 0.7) {
      return 'professional';
    } else {
      return 'friendly';
    }
  }

  /**
   * Add urgency indicators to message
   */
  static addUrgencyIndicators(message: string, urgency: 'low' | 'medium' | 'high'): string {
    switch (urgency) {
      case 'high':
        return message.replace('Would you like', 'I can arrange for');
      case 'medium':
        return message.replace('Would you like', 'Would you be interested in');
      default:
        return message;
    }
  }

  /**
   * Generate appointment confirmation message
   */
  static generateAppointmentConfirmation(
    appointmentDetails: AppointmentDetails,
    customerName?: string
  ): ResponseTemplate {
    const namePrefix = customerName ? `${customerName}, ` : '';
    
    let message = `${namePrefix}Great news! 🎉 Your appointment has been confirmed.\n\n`;
    
    message += `📅 **Appointment Details:**\n`;
    message += `• Type: ${appointmentDetails.type}\n`;
    
    if (appointmentDetails.date) {
      message += `• Date: ${appointmentDetails.date}\n`;
    }
    
    if (appointmentDetails.time) {
      message += `• Time: ${appointmentDetails.time}\n`;
    }
    
    if (appointmentDetails.duration) {
      message += `• Duration: ${appointmentDetails.duration}\n`;
    }
    
    if (appointmentDetails.location) {
      message += `• Location: ${appointmentDetails.location}\n`;
    }
    
    if (appointmentDetails.confirmationId) {
      message += `• Confirmation ID: ${appointmentDetails.confirmationId}\n`;
    }
    
    message += `\n📝 **What to expect:**\n`;
    message += `We'll discuss your needs and how we can help you achieve your goals.\n\n`;
    
    message += `📞 **Need to reschedule?**\n`;
    message += `Just reply to this message or call us.\n\n`;
    
    message += `Looking forward to speaking with you! 😊`;

    return {
      message,
      tone: 'professional',
      includesConversion: false,
      isFormatted: true
    };
  }

  /**
   * Generate appointment reminder message
   */
  static generateAppointmentReminder(
    appointmentDetails: AppointmentDetails,
    customerName?: string,
    hoursUntil?: number
  ): ResponseTemplate {
    const namePrefix = customerName ? `${customerName}, ` : '';
    const timeFrame = hoursUntil ? 
      (hoursUntil <= 1 ? 'in 1 hour' : 
       hoursUntil <= 24 ? `in ${hoursUntil} hours` : 
       'tomorrow') : 'soon';
    
    let message = `${namePrefix}friendly reminder! ⏰\n\n`;
    message += `Your appointment is scheduled ${timeFrame}.\n\n`;
    
    message += `📅 **Details:**\n`;
    message += `• ${appointmentDetails.type}\n`;
    
    if (appointmentDetails.date && appointmentDetails.time) {
      message += `• ${appointmentDetails.date} at ${appointmentDetails.time}\n`;
    }
    
    if (appointmentDetails.location) {
      message += `• ${appointmentDetails.location}\n`;
    }
    
    message += `\n✅ **Please confirm:**\n`;
    message += `Reply "CONFIRM" if you're still available, or let us know if you need to reschedule.\n\n`;
    
    message += `We're looking forward to speaking with you! 😊`;

    return {
      message,
      tone: 'friendly',
      includesConversion: false,
      isFormatted: true
    };
  }

  /**
   * Generate call back confirmation message
   */
  static generateCallBackConfirmation(
    callBackRequest: CallBackRequest,
    estimatedCallTime?: string
  ): ResponseTemplate {
    const namePrefix = callBackRequest.customerName ? `${callBackRequest.customerName}, ` : '';
    
    let message = `${namePrefix}perfect! 📞 Your call back request has been received.\n\n`;
    
    message += `📋 **Call Back Details:**\n`;
    message += `• Topic: ${callBackRequest.topic}\n`;
    message += `• Preferred time: ${callBackRequest.preferredTime}\n`;
    message += `• Priority: ${callBackRequest.urgency}\n`;
    
    if (estimatedCallTime) {
      message += `• Expected call: ${estimatedCallTime}\n`;
    }
    
    message += `\n🎯 **What happens next:**\n`;
    message += `One of our specialists will call you at ${callBackRequest.phoneNumber} `;
    message += `during your preferred time to discuss ${callBackRequest.topic}.\n\n`;
    
    if (callBackRequest.urgency === 'high') {
      message += `⚡ **Urgent request noted** - We'll prioritize your call back.\n\n`;
    }
    
    message += `📱 **Keep your phone handy!**\n`;
    message += `We'll call from a business number. If you miss our call, we'll try again or send you a message.\n\n`;
    
    message += `Thank you for your interest! 😊`;

    return {
      message,
      tone: callBackRequest.urgency === 'high' ? 'urgent' : 'professional',
      includesConversion: false,
      isFormatted: true
    };
  }

  /**
   * Generate booking link message with instructions
   */
  static generateBookingLinkMessage(
    bookingLink: string,
    serviceType?: string,
    customerName?: string
  ): ResponseTemplate {
    const namePrefix = customerName ? `${customerName}, ` : '';
    const service = serviceType || 'consultation';
    
    let message = `${namePrefix}here's your booking link! 🔗\n\n`;
    
    message += `📅 **Book your ${service}:**\n`;
    message += `${bookingLink}\n\n`;
    
    message += `⏱️ **How to book:**\n`;
    message += `1. Click the link above\n`;
    message += `2. Choose your preferred date and time\n`;
    message += `3. Fill in your contact details\n`;
    message += `4. Confirm your booking\n\n`;
    
    message += `✅ **What to expect:**\n`;
    message += `• You'll receive a confirmation email\n`;
    message += `• We'll send you a reminder before the appointment\n`;
    message += `• The session will be tailored to your specific needs\n\n`;
    
    message += `❓ **Need help booking?**\n`;
    message += `Just reply to this message and I'll assist you!\n\n`;
    
    message += `Looking forward to helping you! 😊`;

    return {
      message,
      tone: 'professional',
      includesConversion: false,
      isFormatted: true
    };
  }

  /**
   * Generate error message for failed operations
   */
  static generateErrorMessage(
    errorType: 'booking_failed' | 'callback_failed' | 'system_error' | 'rate_limit',
    customerName?: string
  ): ResponseTemplate {
    const namePrefix = customerName ? `${customerName}, ` : '';
    
    const errorMessages = {
      booking_failed: {
        message: `${namePrefix}I apologize, but there was an issue with the booking system. Please try again in a few minutes, or I can arrange for someone to call you back to help with scheduling.`,
        tone: 'professional' as const
      },
      callback_failed: {
        message: `${namePrefix}I'm sorry, but I couldn't process your call back request right now. Please try again, or feel free to continue chatting with me here.`,
        tone: 'friendly' as const
      },
      system_error: {
        message: `${namePrefix}I'm experiencing some technical difficulties at the moment. Please bear with me while I get back online. You can continue messaging, and I'll respond as soon as possible.`,
        tone: 'professional' as const
      },
      rate_limit: {
        message: `${namePrefix}I'm handling a lot of conversations right now. Please give me a moment to catch up, and I'll be right with you! 😊`,
        tone: 'friendly' as const
      }
    };

    const errorConfig = errorMessages[errorType];
    
    return {
      message: errorConfig.message,
      tone: errorConfig.tone,
      includesConversion: false
    };
  }

  /**
   * Format message with length limits and text formatting
   */
  static formatMessage(
    message: string, 
    options: MessageFormattingOptions = {}
  ): ResponseTemplate {
    const {
      maxLength = 4096, // WhatsApp message limit
      preserveFormatting = true,
      splitOnSentences = true,
      addEllipsis = true
    } = options;

    logger.debug('Formatting message', {
      originalLength: message.length,
      maxLength,
      preserveFormatting,
      splitOnSentences
    });

    // If message is within limits, return as-is
    if (message.length <= maxLength) {
      return {
        message: preserveFormatting ? this.enhanceTextFormatting(message) : message,
        tone: 'professional',
        includesConversion: false,
        isFormatted: true
      };
    }

    // Split message into chunks
    const chunks = this.splitMessage(message, maxLength, splitOnSentences, addEllipsis);
    
    // Format each chunk if needed
    const formattedChunks = preserveFormatting ? 
      chunks.map(chunk => this.enhanceTextFormatting(chunk)) : 
      chunks;

    return {
      message: formattedChunks[0], // Return first chunk as main message
      tone: 'professional',
      includesConversion: false,
      isFormatted: true,
      chunks: formattedChunks
    };
  }

  /**
   * Split message into chunks respecting length limits
   */
  private static splitMessage(
    message: string, 
    maxLength: number, 
    splitOnSentences: boolean,
    addEllipsis: boolean
  ): string[] {
    const chunks: string[] = [];
    let remainingText = message;

    while (remainingText.length > maxLength) {
      let splitPoint = maxLength;

      if (splitOnSentences) {
        // Try to split on sentence boundaries
        const sentenceEnd = remainingText.lastIndexOf('.', maxLength);
        const questionEnd = remainingText.lastIndexOf('?', maxLength);
        const exclamationEnd = remainingText.lastIndexOf('!', maxLength);
        
        const bestSplit = Math.max(sentenceEnd, questionEnd, exclamationEnd);
        
        if (bestSplit > maxLength * 0.7) { // Don't split too early
          splitPoint = bestSplit + 1;
        } else {
          // Fall back to word boundaries
          const wordBoundary = remainingText.lastIndexOf(' ', maxLength);
          if (wordBoundary > maxLength * 0.8) {
            splitPoint = wordBoundary;
          }
        }
      } else {
        // Split on word boundaries
        const wordBoundary = remainingText.lastIndexOf(' ', maxLength);
        if (wordBoundary > 0) {
          splitPoint = wordBoundary;
        }
      }

      let chunk = remainingText.substring(0, splitPoint).trim();
      
      // Add ellipsis if this isn't the last chunk
      if (addEllipsis && remainingText.length > splitPoint) {
        chunk += '...';
      }
      
      chunks.push(chunk);
      remainingText = remainingText.substring(splitPoint).trim();
    }

    // Add remaining text as final chunk
    if (remainingText.length > 0) {
      chunks.push(remainingText);
    }

    return chunks;
  }

  /**
   * Enhance text formatting for WhatsApp
   */
  private static enhanceTextFormatting(message: string): string {
    // Convert markdown-style formatting to WhatsApp formatting
    let formatted = message;

    // Bold text: **text** or __text__ -> *text*
    formatted = formatted.replace(/\*\*(.*?)\*\*/g, '*$1*');
    formatted = formatted.replace(/__(.*?)__/g, '*$1*');

    // Italic text: *text* or _text_ -> _text_
    formatted = formatted.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '_$1_');

    // Strikethrough: ~~text~~ -> ~text~
    formatted = formatted.replace(/~~(.*?)~~/g, '~$1~');

    // Code: `text` -> ```text```
    formatted = formatted.replace(/`([^`]+)`/g, '```$1```');

    return formatted;
  }

  /**
   * Generate template for different response types
   */
  static generateResponseByType(
    type: 'greeting' | 'confirmation' | 'error' | 'conversion' | 'information',
    data: any = {},
    customerName?: string
  ): ResponseTemplate {
    switch (type) {
      case 'greeting':
        return this.generateGreetingResponse(data.isNewUser, customerName);
      
      case 'confirmation':
        if (data.appointmentDetails) {
          return this.generateAppointmentConfirmation(data.appointmentDetails, customerName);
        } else if (data.callBackRequest) {
          return this.generateCallBackConfirmation(data.callBackRequest, data.estimatedCallTime);
        }
        break;
      
      case 'error':
        return this.generateErrorMessage(data.errorType, customerName);
      
      case 'conversion':
        return this.generateConversionResponse(data.analysis, data.conversationState, data.baseResponse);
      
      case 'information':
        return this.formatMessage(data.message, data.options);
    }

    // Fallback
    return {
      message: 'I\'m here to help! How can I assist you today?',
      tone: 'friendly',
      includesConversion: false
    };
  }

  /**
   * Validate message content for WhatsApp compliance
   */
  static validateMessageContent(message: string): { isValid: boolean; issues: string[] } {
    const issues: string[] = [];

    // Check length
    if (message.length > 4096) {
      issues.push('Message exceeds 4096 character limit');
    }

    // Check for prohibited content patterns
    const prohibitedPatterns = [
      /https?:\/\/[^\s]+\.(?:exe|zip|rar|dmg)/i, // Suspicious file downloads
      /click here to claim/i, // Spam-like language
      /urgent.*act now/i, // Aggressive sales language
    ];

    prohibitedPatterns.forEach((pattern, index) => {
      if (pattern.test(message)) {
        issues.push(`Contains prohibited pattern ${index + 1}`);
      }
    });

    // Check for excessive formatting
    const formattingCount = (message.match(/[*_~`]/g) || []).length;
    if (formattingCount > message.length * 0.1) {
      issues.push('Excessive text formatting detected');
    }

    return {
      isValid: issues.length === 0,
      issues
    };
  }

  /**
   * Personalize message with customer context
   */
  static personalizeMessage(
    message: string, 
    conversationState: ConversationState
  ): string {
    const leadProfile = conversationState.leadProfile;
    
    if (!leadProfile) return message;

    // Add context based on previous topics
    if (leadProfile.topics.length > 0) {
      const recentTopic = leadProfile.topics[leadProfile.topics.length - 1];
      message = message.replace(
        'discuss this', 
        `discuss ${recentTopic} and your other questions`
      );
    }

    // Add context based on conversation length
    if (conversationState.context.length >= 8) {
      message = message.replace(
        'Would you like', 
        'Since we\'ve been chatting for a while, would you like'
      );
    }

    return message;
  }
}

export const responseTemplates = ResponseTemplatesService;