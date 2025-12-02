import { logger } from '../utils/logger';
import { config } from '../config';
import { WhatsAppMessage } from '../types';

/**
 * Quick Response Service
 * Provides instant responses for common queries without calling RAG
 * This improves response time and reduces costs
 */

export interface QuickResponseResult {
  matched: boolean;
  response?: string;
  responseType?: 'location' | 'contact' | 'hours' | 'booking' | 'shutter_types' | 'blind_types' | 'services' | 'service_areas';
  confidence: number;
}

export class QuickResponseService {
  
  /**
   * Check if message matches any quick response patterns
   */
  static checkForQuickResponse(message: WhatsAppMessage, customerName?: string): QuickResponseResult {
    const text = message.text.toLowerCase().trim();
    
    logger.debug('Checking for quick response match', {
      from: message.from,
      messageLength: text.length,
      customerName
    });

    // Check each category in priority order
    const checks = [
      { type: 'booking' as const, keywords: config.quickResponseKeywords.booking, handler: this.getBookingResponse },
      { type: 'service_areas' as const, keywords: ['service areas', 'service locations', 'where do you serve', 'locations you cover', 'areas you cover', 'do you cover', 'service area', 'locations you serve', 'locations u serve', 'what locations'], handler: this.getServiceAreasResponse },
      { type: 'location' as const, keywords: config.quickResponseKeywords.location, handler: this.getLocationResponse },
      { type: 'contact' as const, keywords: config.quickResponseKeywords.contact, handler: this.getContactResponse },
      { type: 'hours' as const, keywords: config.quickResponseKeywords.hours, handler: this.getHoursResponse },
      { type: 'shutter_types' as const, keywords: ['shutter types', 'types of shutters', 'what shutters', 'shutter options', 'shutter styles'], handler: this.getShutterTypesResponse },
      { type: 'blind_types' as const, keywords: ['blind types', 'types of blinds', 'what blinds', 'blind options', 'blind styles'], handler: this.getBlindTypesResponse },
      { type: 'services' as const, keywords: ['your services', 'what services', 'services do you', 'what do you offer', 'products and services', 'warranty', 'guarantee'], handler: this.getServicesResponse },
    ];

    for (const check of checks) {
      if (this.matchesKeywords(text, check.keywords)) {
        const response = check.handler(customerName);
        
        // If handler returns null, it means we should fall back to RAG
        if (response === null) {
          logger.debug('Quick response matched but no data configured, falling back to RAG', {
            from: message.from,
            responseType: check.type
          });
          continue;
        }
        
        logger.info('Quick response matched', {
          from: message.from,
          responseType: check.type,
          messagePreview: text.substring(0, 50)
        });

        return {
          matched: true,
          response,
          responseType: check.type,
          confidence: 1.0 // High confidence for exact matches
        };
      }
    }

    logger.debug('No quick response match found', {
      from: message.from
    });

    return {
      matched: false,
      confidence: 0
    };
  }

  /**
   * Check if text matches any of the keywords
   */
  private static matchesKeywords(text: string, keywords: string[]): boolean {
    // Filter out empty keywords
    const validKeywords = keywords.filter(k => k && k.trim().length > 0);
    
    if (validKeywords.length === 0) return false;
    
    return validKeywords.some(keyword => {
      // Match whole words or phrases
      const regex = new RegExp(`\\b${keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      return regex.test(text);
    });
  }

  /**
   * Generate location response
   */
  private static getLocationResponse(customerName?: string): string {
    const namePrefix = customerName ? `${customerName}, ` : '';
    const location = config.businessInfo.location;
    const website = config.businessInfo.website;

    if (!location) {
      return `${namePrefix}You can find our location details on our website: ${website}`;
    }

    let response = `${namePrefix}We're located at:\n📍 ${location}`;
    
    if (website) {
      response += `\n\nVisit our website for directions: ${website}`;
    }

    return response;
  }

  /**
   * Generate contact response
   */
  private static getContactResponse(customerName?: string): string {
    const namePrefix = customerName ? `${customerName}, ` : '';
    const phone = config.businessInfo.phone;
    const email = config.businessInfo.email;

    let response = `${namePrefix}Here's how to reach us:\n`;
    
    if (phone) {
      response += `📞 Phone: ${phone}\n`;
    }
    
    if (email) {
      response += `📧 Email: ${email}\n`;
    }

    if (!phone && !email) {
      response += `Please use this WhatsApp chat to contact us!`;
    }

    return response.trim();
  }

  /**
   * Generate hours response
   */
  private static getHoursResponse(customerName?: string): string {
    const namePrefix = customerName ? `${customerName}, ` : '';
    const hours = config.businessInfo.hours;

    if (!hours) {
      return `${namePrefix}Please contact us to learn about our business hours!`;
    }

    return `${namePrefix}Our business hours:\n🕐 ${hours}`;
  }

  /**
   * Generate booking response
   */
  private static getBookingResponse(customerName?: string): string {
    const namePrefix = customerName ? `${customerName}, ` : '';
    const bookingLink = config.businessInfo.bookingLink;

    if (!bookingLink) {
      return `${namePrefix}I'd be happy to help you book! Let me know when you'd like to schedule, or would you prefer a call back?`;
    }

    return `${namePrefix}Perfect! Here's your booking link:\n\n🔗 ${bookingLink}\n\nClick to choose your preferred time!`;
  }

  /**
   * Generate shutter types response
   */
  private static getShutterTypesResponse(customerName?: string): string | null {
    const namePrefix = customerName ? `${customerName}, ` : '';
    const shutterTypes = process.env.SHUTTER_TYPES;

    if (!shutterTypes) {
      return null; // Fall back to RAG
    }

    const types = shutterTypes.split(',').map(t => t.trim()).filter(t => t);
    
    if (types.length === 0) {
      return null; // Fall back to RAG
    }

    let response = `${namePrefix}We offer these shutter types:\n\n`;
    types.forEach(type => {
      response += `• ${type}\n`;
    });

    return response.trim();
  }

  /**
   * Generate blind types response
   */
  private static getBlindTypesResponse(customerName?: string): string | null {
    const namePrefix = customerName ? `${customerName}, ` : '';
    const blindTypes = process.env.BLIND_TYPES;

    if (!blindTypes) {
      return null; // Fall back to RAG
    }

    const types = blindTypes.split(',').map(t => t.trim()).filter(t => t);
    
    if (types.length === 0) {
      return null; // Fall back to RAG
    }

    let response = `${namePrefix}We offer these blind types:\n\n`;
    types.forEach(type => {
      response += `• ${type}\n`;
    });

    return response.trim();
  }

  /**
   * Generate services response
   */
  private static getServicesResponse(customerName?: string): string | null {
    const namePrefix = customerName ? `${customerName}, ` : '';
    const services = process.env.PRODUCTS_AND_SERVICES;

    if (!services) {
      return null; // Fall back to RAG
    }

    const serviceList = services.split(',').map(s => s.trim()).filter(s => s);
    
    if (serviceList.length === 0) {
      return null; // Fall back to RAG
    }

    let response = `${namePrefix}We offer:\n\n`;
    serviceList.forEach(service => {
      response += `• ${service}\n`;
    });

    return response.trim();
  }

  /**
   * Generate service areas response
   */
  private static getServiceAreasResponse(customerName?: string): string | null {
    const namePrefix = customerName ? `${customerName}, ` : '';
    const serviceAreas = process.env.SERVICE_AREAS;

    if (!serviceAreas) {
      return null; // Fall back to RAG
    }

    const areas = serviceAreas.split(',').map(a => a.trim()).filter(a => a);
    
    if (areas.length === 0) {
      return null; // Fall back to RAG
    }

    // Format as a simple sentence
    if (areas.length === 1) {
      return `${namePrefix}We serve ${areas[0]}.`;
    } else if (areas.length === 2) {
      return `${namePrefix}We serve ${areas[0]} and ${areas[1]}.`;
    } else {
      const lastArea = areas.pop();
      return `${namePrefix}We serve ${areas.join(', ')}, and ${lastArea}.`;
    }
  }

  /**
   * Get all available quick responses (for testing/debugging)
   */
  static getAvailableQuickResponses(): {
    location: boolean;
    contact: boolean;
    hours: boolean;
    booking: boolean;
    shutter_types: boolean;
    blind_types: boolean;
    services: boolean;
    service_areas: boolean;
  } {
    return {
      location: !!config.businessInfo.location,
      contact: !!(config.businessInfo.phone || config.businessInfo.email),
      hours: !!config.businessInfo.hours,
      booking: !!config.businessInfo.bookingLink,
      shutter_types: !!process.env.SHUTTER_TYPES,
      blind_types: !!process.env.BLIND_TYPES,
      services: !!process.env.PRODUCTS_AND_SERVICES,
      service_areas: !!process.env.SERVICE_AREAS
    };
  }

  /**
   * Get quick response statistics
   */
  static getQuickResponseStats(): {
    totalKeywords: number;
    configuredResponses: number;
    keywordsByType: Record<string, number>;
  } {
    const keywordsByType = {
      location: config.quickResponseKeywords.location.filter(k => k).length,
      contact: config.quickResponseKeywords.contact.filter(k => k).length,
      hours: config.quickResponseKeywords.hours.filter(k => k).length,
      booking: config.quickResponseKeywords.booking.filter(k => k).length,
      service_areas: 7, // Hardcoded keywords in checks array
      shutter_types: 5,
      blind_types: 5,
      services: 5
    };

    const totalKeywords = Object.values(keywordsByType).reduce((sum, count) => sum + count, 0);
    const available = this.getAvailableQuickResponses();
    const configuredResponses = Object.values(available).filter(Boolean).length;

    return {
      totalKeywords,
      configuredResponses,
      keywordsByType
    };
  }
}

export const quickResponseService = QuickResponseService;
