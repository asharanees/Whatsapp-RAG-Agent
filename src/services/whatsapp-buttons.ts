import { logger } from '../utils/logger';
import { config } from '../config';
import axios from 'axios';

/**
 * WhatsApp Interactive Buttons Service
 * Sends interactive button messages for better UX
 */

export interface ButtonAction {
  id: string;
  title: string;
}

export interface InteractiveButtonMessage {
  to: string;
  bodyText: string;
  buttons: ButtonAction[];
  footerText?: string;
}

export class WhatsAppButtonsService {
  private accessToken: string;
  private phoneNumberId: string;
  private apiUrl: string;

  constructor() {
    this.accessToken = config.whatsapp.accessToken;
    this.phoneNumberId = config.whatsapp.phoneNumberId;
    this.apiUrl = `https://graph.facebook.com/v18.0/${this.phoneNumberId}/messages`;
  }

  /**
   * Send interactive button message
   */
  async sendButtonMessage(message: InteractiveButtonMessage): Promise<{
    success: boolean;
    messageId?: string;
    error?: string;
  }> {
    try {
      logger.info('Sending interactive button message', {
        to: message.to,
        buttonCount: message.buttons.length
      });

      const payload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: message.to,
        type: 'interactive',
        interactive: {
          type: 'button',
          body: {
            text: message.bodyText
          },
          ...(message.footerText && {
            footer: {
              text: message.footerText
            }
          }),
          action: {
            buttons: message.buttons.map(btn => ({
              type: 'reply',
              reply: {
                id: btn.id,
                title: btn.title
              }
            }))
          }
        }
      };

      const response = await axios.post(this.apiUrl, payload, {
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json'
        }
      });

      logger.info('Interactive button message sent successfully', {
        to: message.to,
        messageId: response.data.messages?.[0]?.id
      });

      return {
        success: true,
        messageId: response.data.messages?.[0]?.id
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error sending interactive button message', {
        error: errorMessage,
        to: message.to
      });

      return {
        success: false,
        error: errorMessage
      };
    }
  }

  /**
   * Send conversion options as buttons (Book / Callback / Catalogue)
   */
  async sendConversionButtons(
    to: string,
    customerName?: string,
    contextMessage?: string
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    const namePrefix = customerName ? `${customerName}, ` : '';
    const bodyText = contextMessage || `${namePrefix}How would you like to proceed?`;

    const buttons: ButtonAction[] = [
      { 
        id: config.interactiveButtons.bookConsultation.id, 
        title: config.interactiveButtons.bookConsultation.label 
      },
      { 
        id: config.interactiveButtons.requestCallback.id, 
        title: config.interactiveButtons.requestCallback.label 
      }
    ];

    // Add catalogue button if URL is configured
    if (config.businessInfo.productCatalogueUrl) {
      buttons.push({
        id: config.interactiveButtons.viewCatalogue.id,
        title: config.interactiveButtons.viewCatalogue.label
      });
      
      logger.info('Added catalogue button', {
        catalogueUrl: config.businessInfo.productCatalogueUrl,
        buttonCount: buttons.length
      });
    } else {
      logger.warn('Catalogue button not added - URL not configured', {
        productCatalogueUrl: config.businessInfo.productCatalogueUrl
      });
    }

    return this.sendButtonMessage({
      to,
      bodyText,
      buttons,
      footerText: 'Choose an option above'
    });
  }

  /**
   * Send quick info buttons (Location / Contact / Hours)
   */
  async sendQuickInfoButtons(
    to: string,
    customerName?: string
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    const namePrefix = customerName ? `${customerName}, ` : '';
    const bodyText = `${namePrefix}What information would you like?`;

    const buttons: ButtonAction[] = [];
    
    if (config.businessInfo.location) {
      buttons.push({ id: 'get_location', title: '📍 Location' });
    }
    
    if (config.businessInfo.phone || config.businessInfo.email) {
      buttons.push({ id: 'get_contact', title: '📞 Contact' });
    }
    
    if (config.businessInfo.hours) {
      buttons.push({ id: 'get_hours', title: '🕐 Hours' });
    }

    // WhatsApp allows max 3 buttons
    if (buttons.length > 3) {
      buttons.length = 3;
    }

    if (buttons.length === 0) {
      return { success: false, error: 'No quick info configured' };
    }

    return this.sendButtonMessage({
      to,
      bodyText,
      buttons,
      footerText: 'Tap a button for instant info'
    });
  }

  /**
   * Send callback time selection buttons
   */
  async sendCallbackTimeButtons(
    to: string,
    customerName?: string
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    const namePrefix = customerName ? `${customerName}, ` : '';
    const bodyText = `${namePrefix}When would you like us to call you?`;

    return this.sendButtonMessage({
      to,
      bodyText,
      buttons: [
        { id: 'callback_morning', title: '🌅 Morning' },
        { id: 'callback_afternoon', title: '☀️ Afternoon' },
        { id: 'callback_anytime', title: '⏰ Anytime' }
      ],
      footerText: 'Or type your preferred time'
    });
  }

  /**
   * Handle button response from customer
   */
  static async handleButtonResponse(buttonId: string, from: string): Promise<{
    action: 'book' | 'callback' | 'catalogue' | 'location' | 'contact' | 'hours' | 'callback_time' | 'unknown';
    data?: any;
  }> {
    logger.info('Handling button response', {
      buttonId,
      from
    });

    // Map button IDs to actions (using config for dynamic button IDs)
    const buttonActions: Record<string, any> = {
      [config.interactiveButtons.bookConsultation.id]: { action: 'book' },
      [config.interactiveButtons.requestCallback.id]: { action: 'callback' },
      [config.interactiveButtons.viewCatalogue.id]: { action: 'catalogue' },
      'get_location': { action: 'location' },
      'get_contact': { action: 'contact' },
      'get_hours': { action: 'hours' },
      'callback_morning': { action: 'callback_time', data: { time: 'morning' } },
      'callback_afternoon': { action: 'callback_time', data: { time: 'afternoon' } },
      'callback_anytime': { action: 'callback_time', data: { time: 'any time' } }
    };

    return buttonActions[buttonId] || { action: 'unknown' };
  }
}

export const whatsappButtonsService = new WhatsAppButtonsService();
