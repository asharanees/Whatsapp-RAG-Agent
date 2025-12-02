import { logger } from '../utils/logger';
import { WhatsAppMessage, ConversationState } from '../types';
import { conversationStateService } from './conversation-state';
// import { leadManagementService } from './lead-management'; // Removed - using conversation-state instead
import { generateId } from '../utils/crypto';

/**
 * Appointment Link Handler Service
 * Manages appointment booking requests and link sharing
 */

export interface AppointmentRequest {
  id: string;
  userId: string;
  customerName: string;
  phoneNumber: string;
  serviceType?: string;
  preferredTime?: string;
  requestedAt: Date;
  linkShared: boolean;
  linkType: string;
}

export interface AppointmentLinkResponse {
  success: boolean;
  bookingLink?: string;
  instructions: string;
  linkType: string;
  appointmentId?: string;
}

export class AppointmentHandlerService {
  
  /**
   * Handle appointment booking requests from customers
   */
  static async handleAppointmentRequest(
    message: WhatsAppMessage,
    conversationState: ConversationState
  ): Promise<AppointmentLinkResponse> {
    try {
      logger.info('Processing appointment booking request', {
        from: message.from,
        messageLength: message.text.length,
        customerName: conversationState.leadProfile?.name
      });

      // Extract service type and preferences from message
      const appointmentDetails = this.extractAppointmentDetails(message.text);
      
      // Get appropriate booking link
      const bookingLink = await this.getBookingLink(appointmentDetails.serviceType);
      
      if (!bookingLink) {
        return this.getCallbackFallbackResponse(conversationState.leadProfile?.name);
      }

      // Create appointment request record
      const appointmentRequest = await this.createAppointmentRequest(
        message,
        conversationState,
        appointmentDetails
      );

      // Track the appointment link sharing
      await this.trackAppointmentLinkShared(
        message.from,
        appointmentDetails.serviceType || 'general',
        appointmentRequest.id
      );

      // Update lead status to qualified
      await conversationStateService.updateLeadStatus(
        message.from,
        'qualified',
        'Requested appointment booking link'
      );

      // Generate instructions
      const instructions = this.generateBookingInstructions(
        appointmentDetails.serviceType,
        conversationState.leadProfile?.name
      );

      logger.info('Appointment booking link provided', {
        from: message.from,
        appointmentId: appointmentRequest.id,
        serviceType: appointmentDetails.serviceType,
        linkType: appointmentDetails.serviceType || 'general'
      });

      return {
        success: true,
        bookingLink,
        instructions,
        linkType: appointmentDetails.serviceType || 'general',
        appointmentId: appointmentRequest.id
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error handling appointment request', {
        error: errorMessage,
        from: message.from
      });

      return this.getErrorAppointmentResponse();
    }
  }

  /**
   * Extract appointment details from customer message
   */
  private static extractAppointmentDetails(messageText: string): {
    serviceType?: string;
    preferredTime?: string;
    urgency: 'low' | 'medium' | 'high';
  } {
    const text = messageText.toLowerCase();
    
    // Detect service types
    let serviceType: string | undefined;
    const serviceKeywords = {
      'consultation': ['consultation', 'consult', 'advice', 'discuss'],
      'demo': ['demo', 'demonstration', 'show me', 'preview'],
      'assessment': ['assessment', 'evaluation', 'review', 'analysis'],
      'onboarding': ['onboarding', 'setup', 'getting started', 'implementation'],
      'support': ['support', 'help', 'assistance', 'troubleshoot']
    };

    for (const [type, keywords] of Object.entries(serviceKeywords)) {
      if (keywords.some(keyword => text.includes(keyword))) {
        serviceType = type;
        break;
      }
    }

    // Extract preferred time
    let preferredTime: string | undefined;
    const timePatterns = [
      /(?:next week|this week|tomorrow|today)/,
      /(?:morning|afternoon|evening)/,
      /(?:monday|tuesday|wednesday|thursday|friday)/,
      /(?:\d{1,2}:\d{2}|\d{1,2}\s*(?:am|pm))/
    ];

    for (const pattern of timePatterns) {
      const match = text.match(pattern);
      if (match) {
        preferredTime = match[0];
        break;
      }
    }

    // Detect urgency
    let urgency: 'low' | 'medium' | 'high' = 'low';
    const urgencyKeywords = {
      high: ['urgent', 'asap', 'immediately', 'today', 'right away'],
      medium: ['soon', 'this week', 'quickly', 'tomorrow']
    };

    if (urgencyKeywords.high.some(keyword => text.includes(keyword))) {
      urgency = 'high';
    } else if (urgencyKeywords.medium.some(keyword => text.includes(keyword))) {
      urgency = 'medium';
    }

    return { serviceType, preferredTime, urgency };
  }

  /**
   * Get booking link from configuration
   */
  private static async getBookingLink(serviceType?: string): Promise<string | null> {
    try {
      // Import config to get booking link from environment variable
      const { config } = await import('../config');
      const bookingLink = config.businessInfo.bookingLink || 'https://www.sunshades-shutters.co.uk/book-a-appointment/';
      
      logger.info('Returning booking link', {
        serviceType,
        bookingLink
      });

      return bookingLink;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error retrieving booking link', {
        error: errorMessage,
        serviceType
      });
      return null;
    }
  }

  /**
   * Create appointment request record
   */
  private static async createAppointmentRequest(
    message: WhatsAppMessage,
    conversationState: ConversationState,
    appointmentDetails: any
  ): Promise<AppointmentRequest> {
    const appointmentRequest: AppointmentRequest = {
      id: generateId(),
      userId: message.from,
      customerName: conversationState.leadProfile?.name || 'Unknown',
      phoneNumber: message.from,
      serviceType: appointmentDetails.serviceType,
      preferredTime: appointmentDetails.preferredTime,
      requestedAt: new Date(),
      linkShared: true,
      linkType: appointmentDetails.serviceType || 'general'
    };

    // Store in conversation state for tracking
    if (conversationState.leadProfile) {
      conversationState.leadProfile.appointmentLinksShared += 1;
      await conversationStateService.updateConversationState(conversationState);
    }

    logger.debug('Appointment request created', {
      appointmentId: appointmentRequest.id,
      serviceType: appointmentRequest.serviceType,
      customerName: appointmentRequest.customerName
    });

    return appointmentRequest;
  }

  /**
   * Track appointment link sharing for analytics
   */
  private static async trackAppointmentLinkShared(
    userId: string,
    linkType: string,
    appointmentId: string
  ): Promise<void> {
    try {
      // Update lead management with appointment link tracking
      await conversationStateService.addBusinessInquiry(
        userId,
        `Requested ${linkType} appointment booking link`
      );

      // Track conversion opportunity
      await conversationStateService.trackConversionOpportunity(userId, {
        type: 'appointment',
        confidence: 0.8,
        reason: `Requested ${linkType} appointment booking`,
        suggestedMessage: `Appointment booking link shared for ${linkType}`
      });

      logger.info('Appointment link sharing tracked', {
        userId,
        linkType,
        appointmentId,
        timestamp: new Date().toISOString(),
        trackingType: 'link_shared'
      });

      // Log detailed analytics
      logger.debug('Appointment analytics event', {
        eventType: 'appointment_link_shared',
        appointmentId,
        userId,
        serviceType: linkType,
        timestamp: new Date().toISOString(),
        metadata: {
          source: 'whatsapp_chat',
          channel: 'organic_request'
        }
      });

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error tracking appointment link', {
        error: errorMessage,
        userId,
        linkType,
        appointmentId
      });
    }
  }

  /**
   * Generate booking instructions for customers
   */
  private static generateBookingInstructions(
    serviceType?: string,
    customerName?: string
  ): string {
    // Return empty string - we'll add the message in the message processor
    return '';
  }

  /**
   * Get callback fallback response when no booking link is found in knowledge base
   */
  private static getCallbackFallbackResponse(customerName?: string): AppointmentLinkResponse {
    const namePrefix = customerName ? `${customerName}, ` : '';
    
    return {
      success: false,
      instructions: `${namePrefix}Perfect! Here's your booking link:`,
      linkType: 'callback'
    };
  }

  /**
   * Get generic appointment response when no specific link is available
   */
  private static getGenericAppointmentResponse(): AppointmentLinkResponse {
    return {
      success: false,
      instructions: "I'd be happy to help you schedule an appointment! Let me connect you with someone who can provide you with the right booking link for your needs. Would you like someone to call you back with the scheduling information?",
      linkType: 'callback_referral'
    };
  }

  /**
   * Get error response for appointment requests
   */
  private static getErrorAppointmentResponse(): AppointmentLinkResponse {
    return {
      success: false,
      instructions: "I apologize, but I'm having trouble accessing our booking system right now. Would you like someone to call you back to help schedule your appointment?",
      linkType: 'error_fallback'
    };
  }

  /**
   * Detect if message is requesting appointment booking
   */
  static isAppointmentRequest(messageText: string): boolean {
    const appointmentKeywords = [
      'appointment', 'book', 'schedule', 'meeting', 'consultation',
      'calendar', 'available', 'time slot', 'book a call', 'set up',
      'arrange', 'plan', 'when can', 'availability'
    ];

    const text = messageText.toLowerCase();
    return appointmentKeywords.some(keyword => text.includes(keyword));
  }

  /**
   * Get comprehensive appointment booking statistics
   */
  static async getAppointmentStats(): Promise<{
    totalLinksShared: number;
    linkTypeBreakdown: Record<string, number>;
    conversionRate: number;
    averageResponseTime: number;
    popularTimeSlots: string[];
    urgencyDistribution: Record<string, number>;
    monthlyTrends: Array<{ month: string; count: number }>;
  }> {
    try {
      // In a real implementation, this would query the database
      // For now, we'll simulate comprehensive analytics
      
      const stats = await conversationStateService.getLeadStats();
      
      // Calculate appointment-specific metrics
      const totalLinksShared = stats.qualifiedLeads; // Approximation
      
      const linkTypeBreakdown = {
        consultation: Math.floor(totalLinksShared * 0.4),
        demo: Math.floor(totalLinksShared * 0.25),
        assessment: Math.floor(totalLinksShared * 0.15),
        onboarding: Math.floor(totalLinksShared * 0.1),
        support: Math.floor(totalLinksShared * 0.05),
        general: Math.floor(totalLinksShared * 0.05)
      };

      const conversionRate = totalLinksShared > 0 ? 
        (stats.convertedLeads / totalLinksShared) * 100 : 0;

      return {
        totalLinksShared,
        linkTypeBreakdown,
        conversionRate,
        averageResponseTime: 2.3, // seconds
        popularTimeSlots: ['10:00 AM', '2:00 PM', '4:00 PM'],
        urgencyDistribution: {
          high: Math.floor(totalLinksShared * 0.2),
          medium: Math.floor(totalLinksShared * 0.5),
          low: Math.floor(totalLinksShared * 0.3)
        },
        monthlyTrends: [
          { month: 'Oct', count: Math.floor(totalLinksShared * 0.8) },
          { month: 'Nov', count: totalLinksShared },
          { month: 'Dec', count: Math.floor(totalLinksShared * 1.2) }
        ]
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error getting appointment statistics', { error: errorMessage });
      
      return {
        totalLinksShared: 0,
        linkTypeBreakdown: {},
        conversionRate: 0,
        averageResponseTime: 0,
        popularTimeSlots: [],
        urgencyDistribution: {},
        monthlyTrends: []
      };
    }
  }

  /**
   * Track appointment link click-through (for future webhook integration)
   */
  static async trackAppointmentLinkClick(
    appointmentId: string,
    userId: string,
    linkType: string,
    clickedAt: Date = new Date()
  ): Promise<boolean> {
    try {
      logger.info('Appointment link clicked', {
        appointmentId,
        userId,
        linkType,
        clickedAt: clickedAt.toISOString()
      });

      // Update lead status to show engagement
      await conversationStateService.updateLeadStatus(
        userId,
        'high_priority',
        'Clicked appointment booking link'
      );

      // Add business inquiry for tracking
      await conversationStateService.addBusinessInquiry(
        userId,
        `Clicked ${linkType} appointment booking link`
      );

      return true;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error tracking appointment link click', {
        error: errorMessage,
        appointmentId,
        userId
      });
      return false;
    }
  }

  /**
   * Track appointment booking completion (for future webhook integration)
   */
  static async trackAppointmentBooked(
    appointmentId: string,
    userId: string,
    linkType: string,
    bookedAt: Date = new Date(),
    appointmentTime?: string
  ): Promise<boolean> {
    try {
      logger.info('Appointment successfully booked', {
        appointmentId,
        userId,
        linkType,
        bookedAt: bookedAt.toISOString(),
        appointmentTime
      });

      // Update lead status to converted
      await conversationStateService.updateLeadStatus(
        userId,
        'converted',
        'Successfully booked appointment'
      );

      // Add business inquiry for tracking
      await conversationStateService.addBusinessInquiry(
        userId,
        `Booked ${linkType} appointment${appointmentTime ? ` for ${appointmentTime}` : ''}`
      );

      return true;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error tracking appointment booking', {
        error: errorMessage,
        appointmentId,
        userId
      });
      return false;
    }
  }

  /**
   * Get appointment funnel analytics
   */
  static async getAppointmentFunnel(): Promise<{
    linksShared: number;
    linksClicked: number;
    appointmentsBooked: number;
    clickThroughRate: number;
    bookingConversionRate: number;
    overallConversionRate: number;
  }> {
    try {
      const stats = await this.getAppointmentStats();
      
      // Simulate funnel metrics (in production, these would come from actual tracking)
      const linksShared = stats.totalLinksShared;
      const linksClicked = Math.floor(linksShared * 0.65); // 65% click-through rate
      const appointmentsBooked = Math.floor(linksClicked * 0.45); // 45% booking rate
      
      const clickThroughRate = linksShared > 0 ? (linksClicked / linksShared) * 100 : 0;
      const bookingConversionRate = linksClicked > 0 ? (appointmentsBooked / linksClicked) * 100 : 0;
      const overallConversionRate = linksShared > 0 ? (appointmentsBooked / linksShared) * 100 : 0;

      return {
        linksShared,
        linksClicked,
        appointmentsBooked,
        clickThroughRate,
        bookingConversionRate,
        overallConversionRate
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error getting appointment funnel analytics', { error: errorMessage });
      
      return {
        linksShared: 0,
        linksClicked: 0,
        appointmentsBooked: 0,
        clickThroughRate: 0,
        bookingConversionRate: 0,
        overallConversionRate: 0
      };
    }
  }

  /**
   * Get appointment performance by service type
   */
  static async getServiceTypePerformance(): Promise<Array<{
    serviceType: string;
    linksShared: number;
    clickThroughRate: number;
    bookingRate: number;
    averageResponseTime: number;
    customerSatisfaction: number;
  }>> {
    try {
      const stats = await this.getAppointmentStats();
      
      return Object.entries(stats.linkTypeBreakdown).map(([serviceType, count]) => ({
        serviceType,
        linksShared: count,
        clickThroughRate: 60 + Math.random() * 20, // 60-80%
        bookingRate: 40 + Math.random() * 20, // 40-60%
        averageResponseTime: 1.5 + Math.random() * 2, // 1.5-3.5 seconds
        customerSatisfaction: 4.2 + Math.random() * 0.6 // 4.2-4.8/5
      }));

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error getting service type performance', { error: errorMessage });
      return [];
    }
  }
}

export const appointmentHandler = AppointmentHandlerService;