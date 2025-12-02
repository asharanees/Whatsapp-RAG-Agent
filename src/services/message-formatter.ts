import { logger } from '../utils/logger';
import { ResponseTemplatesService, ResponseTemplate, MessageFormattingOptions } from './response-templates';

/**
 * Message Formatter Service
 * Handles advanced message formatting, template management, and WhatsApp-specific formatting
 */

export interface MessageTemplate {
  id: string;
  name: string;
  content: string;
  variables: string[];
  category: 'greeting' | 'confirmation' | 'reminder' | 'error' | 'conversion' | 'information';
  maxLength?: number;
  formatting?: MessageFormattingOptions;
}

export interface TemplateVariable {
  name: string;
  value: string;
  required: boolean;
}

export class MessageFormatterService {
  private static templates: Map<string, MessageTemplate> = new Map();

  /**
   * Initialize default message templates
   */
  static initializeDefaultTemplates(): void {
    const defaultTemplates: MessageTemplate[] = [
      {
        id: 'greeting_new_user',
        name: 'New User Greeting',
        content: 'Hello! 👋 Welcome! I\'m your AI assistant and I\'m here to help you. What\'s your name?',
        variables: [],
        category: 'greeting'
      },
      {
        id: 'greeting_returning_user',
        name: 'Returning User Greeting',
        content: 'Hello again, {{customerName}}! How can I help you today?',
        variables: ['customerName'],
        category: 'greeting'
      },
      {
        id: 'appointment_confirmation',
        name: 'Appointment Confirmation',
        content: '{{customerName}}, great news! 🎉 Your {{appointmentType}} appointment has been confirmed for {{date}} at {{time}}. We\'ll send you a reminder closer to the date. Looking forward to speaking with you! 😊',
        variables: ['customerName', 'appointmentType', 'date', 'time'],
        category: 'confirmation'
      },
      {
        id: 'callback_confirmation',
        name: 'Call Back Confirmation',
        content: '{{customerName}}, perfect! 📞 Your call back request has been received. One of our specialists will call you at {{phoneNumber}} during your preferred time to discuss {{topic}}. Thank you for your interest! 😊',
        variables: ['customerName', 'phoneNumber', 'topic'],
        category: 'confirmation'
      },
      {
        id: 'appointment_reminder',
        name: 'Appointment Reminder',
        content: '{{customerName}}, friendly reminder! ⏰ Your {{appointmentType}} appointment is {{timeFrame}}. Please reply "CONFIRM" if you\'re still available. We\'re looking forward to speaking with you! 😊',
        variables: ['customerName', 'appointmentType', 'timeFrame'],
        category: 'reminder'
      },
      {
        id: 'booking_link',
        name: 'Booking Link Message',
        content: '{{customerName}}, here\'s your booking link! 🔗\n\n📅 **Book your {{serviceType}}:**\n{{bookingLink}}\n\n⏱️ **How to book:**\n1. Click the link above\n2. Choose your preferred date and time\n3. Fill in your contact details\n4. Confirm your booking\n\nLooking forward to helping you! 😊',
        variables: ['customerName', 'serviceType', 'bookingLink'],
        category: 'information'
      },
      {
        id: 'system_error',
        name: 'System Error Message',
        content: '{{customerName}}, I\'m experiencing some technical difficulties at the moment. Please bear with me while I get back online. You can continue messaging, and I\'ll respond as soon as possible.',
        variables: ['customerName'],
        category: 'error'
      },
      {
        id: 'conversion_both_options',
        name: 'Conversion - Both Options',
        content: '{{customerName}}, would you like to schedule a consultation to discuss this in detail, or would you prefer someone to call you back at your convenience?',
        variables: ['customerName'],
        category: 'conversion'
      }
    ];

    defaultTemplates.forEach(template => {
      this.templates.set(template.id, template);
    });

    logger.info('Default message templates initialized', {
      templateCount: defaultTemplates.length
    });
  }

  /**
   * Register a new message template
   */
  static registerTemplate(template: MessageTemplate): void {
    this.templates.set(template.id, template);
    logger.debug('Message template registered', {
      templateId: template.id,
      templateName: template.name,
      category: template.category
    });
  }

  /**
   * Get a template by ID
   */
  static getTemplate(templateId: string): MessageTemplate | undefined {
    return this.templates.get(templateId);
  }

  /**
   * Get templates by category
   */
  static getTemplatesByCategory(category: MessageTemplate['category']): MessageTemplate[] {
    return Array.from(this.templates.values()).filter(template => template.category === category);
  }

  /**
   * Render a template with variables
   */
  static renderTemplate(
    templateId: string, 
    variables: Record<string, string> = {}
  ): ResponseTemplate | null {
    const template = this.templates.get(templateId);
    
    if (!template) {
      logger.error('Template not found', { templateId });
      return null;
    }

    try {
      let renderedContent = template.content;

      // Replace template variables
      template.variables.forEach(variableName => {
        const value = variables[variableName] || '';
        const placeholder = `{{${variableName}}}`;
        renderedContent = renderedContent.replace(new RegExp(placeholder, 'g'), value);
      });

      // Check for unreplaced variables
      const unreplacedVariables = renderedContent.match(/\{\{[^}]+\}\}/g);
      if (unreplacedVariables) {
        logger.warn('Template has unreplaced variables', {
          templateId,
          unreplacedVariables
        });
        
        // Remove unreplaced variables
        unreplacedVariables.forEach(variable => {
          renderedContent = renderedContent.replace(variable, '');
        });
      }

      // Apply formatting if specified
      const formattingOptions = template.formatting || {
        maxLength: template.maxLength || 4096,
        preserveFormatting: true,
        splitOnSentences: true
      };

      const formattedResponse = ResponseTemplatesService.formatMessage(
        renderedContent, 
        formattingOptions
      );

      logger.debug('Template rendered successfully', {
        templateId,
        originalLength: template.content.length,
        renderedLength: renderedContent.length,
        hasChunks: !!formattedResponse.chunks
      });

      return formattedResponse;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error rendering template', {
        error: errorMessage,
        templateId
      });
      return null;
    }
  }

  /**
   * Format message for WhatsApp with advanced options
   */
  static formatForWhatsApp(
    message: string,
    options: MessageFormattingOptions & {
      enableEmojis?: boolean;
      enableFormatting?: boolean;
      enableLineBreaks?: boolean;
    } = {}
  ): ResponseTemplate {
    const {
      enableEmojis = true,
      enableFormatting = true,
      enableLineBreaks = true,
      ...formattingOptions
    } = options;

    let processedMessage = message;

    // Process emojis
    if (enableEmojis) {
      processedMessage = this.enhanceWithEmojis(processedMessage);
    }

    // Process formatting
    if (enableFormatting) {
      processedMessage = this.enhanceTextFormatting(processedMessage);
    }

    // Process line breaks
    if (enableLineBreaks) {
      processedMessage = this.optimizeLineBreaks(processedMessage);
    }

    // Apply standard formatting
    return ResponseTemplatesService.formatMessage(processedMessage, formattingOptions);
  }

  /**
   * Enhance message with contextual emojis
   */
  private static enhanceWithEmojis(message: string): string {
    const emojiMappings = [
      { pattern: /\b(appointment|meeting|consultation)\b/gi, emoji: '📅' },
      { pattern: /\b(call|phone|callback)\b/gi, emoji: '📞' },
      { pattern: /\b(confirmed|confirmation|success)\b/gi, emoji: '✅' },
      { pattern: /\b(reminder|remember)\b/gi, emoji: '⏰' },
      { pattern: /\b(link|booking|schedule)\b/gi, emoji: '🔗' },
      { pattern: /\b(help|assist|support)\b/gi, emoji: '🤝' },
      { pattern: /\b(welcome|hello|hi)\b/gi, emoji: '👋' },
      { pattern: /\b(great|excellent|perfect)\b/gi, emoji: '🎉' },
      { pattern: /\b(question|ask|inquiry)\b/gi, emoji: '❓' },
      { pattern: /\b(urgent|important|priority)\b/gi, emoji: '⚡' }
    ];

    let enhanced = message;

    emojiMappings.forEach(({ pattern, emoji }) => {
      // Only add emoji if it's not already present near the word
      enhanced = enhanced.replace(pattern, (match, offset) => {
        const before = enhanced.substring(Math.max(0, offset - 3), offset);
        const after = enhanced.substring(offset + match.length, offset + match.length + 3);
        
        // Don't add emoji if one is already nearby
        if (before.includes(emoji) || after.includes(emoji)) {
          return match;
        }
        
        return `${match} ${emoji}`;
      });
    });

    return enhanced;
  }

  /**
   * Enhance text formatting for WhatsApp
   */
  private static enhanceTextFormatting(message: string): string {
    let formatted = message;

    // Convert markdown-style formatting to WhatsApp formatting
    // Bold text: **text** -> *text*
    formatted = formatted.replace(/\*\*(.*?)\*\*/g, '*$1*');
    
    // Italic text: _text_ -> _text_ (already correct)
    
    // Strikethrough: ~~text~~ -> ~text~
    formatted = formatted.replace(/~~(.*?)~~/g, '~$1~');
    
    // Code: `text` -> ```text```
    formatted = formatted.replace(/`([^`]+)`/g, '```$1```');

    // Enhance headers with formatting
    formatted = formatted.replace(/^### (.*$)/gm, '*$1*');
    formatted = formatted.replace(/^## (.*$)/gm, '*$1*');
    formatted = formatted.replace(/^# (.*$)/gm, '*$1*');

    return formatted;
  }

  /**
   * Optimize line breaks for better readability
   */
  private static optimizeLineBreaks(message: string): string {
    let optimized = message;

    // Ensure proper spacing around sections
    optimized = optimized.replace(/([.!?])\s*\n\s*([A-Z])/g, '$1\n\n$2');
    
    // Clean up excessive line breaks
    optimized = optimized.replace(/\n{3,}/g, '\n\n');
    
    // Ensure bullet points have proper spacing
    optimized = optimized.replace(/\n([•·*-])/g, '\n$1');
    
    return optimized.trim();
  }

  /**
   * Validate template variables
   */
  static validateTemplateVariables(
    templateId: string, 
    variables: Record<string, string>
  ): { isValid: boolean; missingVariables: string[] } {
    const template = this.templates.get(templateId);
    
    if (!template) {
      return { isValid: false, missingVariables: [] };
    }

    const missingVariables = template.variables.filter(
      variableName => !variables.hasOwnProperty(variableName) || !variables[variableName]
    );

    return {
      isValid: missingVariables.length === 0,
      missingVariables
    };
  }

  /**
   * Get all available templates
   */
  static getAllTemplates(): MessageTemplate[] {
    return Array.from(this.templates.values());
  }

  /**
   * Remove a template
   */
  static removeTemplate(templateId: string): boolean {
    const existed = this.templates.has(templateId);
    this.templates.delete(templateId);
    
    if (existed) {
      logger.debug('Template removed', { templateId });
    }
    
    return existed;
  }

  /**
   * Clear all templates
   */
  static clearAllTemplates(): void {
    this.templates.clear();
    logger.info('All templates cleared');
  }
}

// Initialize default templates when the module is loaded
MessageFormatterService.initializeDefaultTemplates();

export const messageFormatter = MessageFormatterService;