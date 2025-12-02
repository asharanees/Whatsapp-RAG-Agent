import { logger } from '../utils/logger';
import { WhatsAppMessage, ConversationState } from '../types';
import { messageParser } from './message-parser';

/**
 * Message Router Service
 * Routes messages to appropriate handlers based on content and conversation state
 */

export type MessageRoute = 
  | 'rag_agent'      // Send to RAG agent for AI response
  | 'lead_capture'   // Capture lead information
  | 'conversion'     // Handle appointment/callback requests
  | 'greeting'       // Handle greeting messages
  | 'unsupported';   // Unsupported message type

export interface RoutingDecision {
  route: MessageRoute;
  reason: string;
  priority: 'low' | 'medium' | 'high';
  requiresResponse: boolean;
  metadata?: Record<string, any>;
}

export class MessageRouter {
  /**
   * Route message based on content and conversation state
   */
  static routeMessage(
    message: WhatsAppMessage, 
    conversationState?: ConversationState
  ): RoutingDecision {
    logger.info('Routing message', {
      from: message.from,
      type: message.type,
      hasState: !!conversationState
    });

    // Handle unsupported message types
    if (message.type !== 'text') {
      return {
        route: 'unsupported',
        reason: `Unsupported message type: ${message.type}`,
        priority: 'low',
        requiresResponse: true,
        metadata: { messageType: message.type }
      };
    }

    // Extract intent from message
    const intentAnalysis = messageParser.extractIntent(message.text);
    
    logger.debug('Intent analysis', {
      intent: intentAnalysis.intent,
      confidence: intentAnalysis.confidence,
      keywords: intentAnalysis.keywords
    });

    // Check if this is a new conversation (no state)
    if (!conversationState) {
      return this.routeNewConversation(message, intentAnalysis);
    }

    // Check if user has provided name yet
    if (!conversationState.leadProfile?.name) {
      logger.debug('No name found in conversation state', {
        from: message.from,
        hasLeadProfile: !!conversationState.leadProfile,
        leadProfileKeys: conversationState.leadProfile ? Object.keys(conversationState.leadProfile) : []
      });
      return this.routeLeadCapture(message, intentAnalysis);
    }

    logger.debug('User has name, routing to existing conversation', {
      from: message.from,
      userName: conversationState.leadProfile.name
    });

    // Route based on intent for existing conversations
    return this.routeExistingConversation(message, intentAnalysis, conversationState);
  }

  /**
   * Route messages for new conversations
   */
  private static routeNewConversation(
    message: WhatsAppMessage,
    intentAnalysis: ReturnType<typeof messageParser.extractIntent>
  ): RoutingDecision {
    // For new conversations, always start with lead capture (get name)
    if (intentAnalysis.intent === 'greeting') {
      return {
        route: 'greeting',
        reason: 'New conversation with greeting',
        priority: 'high',
        requiresResponse: true,
        metadata: { 
          isNewUser: true,
          intent: intentAnalysis.intent,
          nextStep: 'lead_capture'
        }
      };
    }

    // Direct to lead capture for new users
    return {
      route: 'lead_capture',
      reason: 'New conversation - need to capture lead information',
      priority: 'high',
      requiresResponse: true,
      metadata: { 
        isNewUser: true,
        intent: intentAnalysis.intent
      }
    };
  }

  /**
   * Route messages for lead capture (getting user name)
   */
  private static routeLeadCapture(
    message: WhatsAppMessage,
    intentAnalysis: ReturnType<typeof messageParser.extractIntent>
  ): RoutingDecision {
    logger.debug('Routing to lead capture', {
      from: message.from,
      intent: intentAnalysis.intent,
      messageText: message.text.substring(0, 50)
    });

    return {
      route: 'lead_capture',
      reason: 'User has not provided name yet',
      priority: 'high',
      requiresResponse: true,
      metadata: {
        intent: intentAnalysis.intent,
        expectingName: true
      }
    };
  }

  /**
   * Route messages for existing conversations with lead info
   */
  private static routeExistingConversation(
    message: WhatsAppMessage,
    intentAnalysis: ReturnType<typeof messageParser.extractIntent>,
    conversationState: ConversationState
  ): RoutingDecision {
    // CRITICAL: Filter out simple acknowledgments to prevent unnecessary RAG calls
    const simpleAcknowledgments = /^(ok|okay|thanks|thank you|got it|understood|cool|great|nice|good|sure|alright|fine|yes|no|k|kk)$/i;
    if (simpleAcknowledgments.test(message.text.trim())) {
      logger.info('Simple acknowledgment detected - skipping RAG', {
        from: message.from,
        message: message.text
      });
      
      // Don't send a response for simple acknowledgments
      return {
        route: 'rag_agent',
        reason: 'Simple acknowledgment - no response needed',
        priority: 'low',
        requiresResponse: false, // Don't respond to simple acknowledgments
        metadata: {
          isAcknowledgment: true
        }
      };
    }

    // High priority intents that bypass normal flow
    switch (intentAnalysis.intent) {
      case 'appointment':
        return {
          route: 'conversion',
          reason: 'User requesting appointment booking',
          priority: 'high',
          requiresResponse: true,
          metadata: {
            conversionType: 'appointment',
            intent: intentAnalysis.intent,
            keywords: intentAnalysis.keywords
          }
        };

      case 'callback':
        return {
          route: 'conversion',
          reason: 'User requesting callback',
          priority: 'high',
          requiresResponse: true,
          metadata: {
            conversionType: 'callback',
            intent: intentAnalysis.intent,
            keywords: intentAnalysis.keywords
          }
        };

      case 'human':
        // For MVP, we'll treat human requests as high-priority conversions
        return {
          route: 'conversion',
          reason: 'User requesting human assistance',
          priority: 'high',
          requiresResponse: true,
          metadata: {
            conversionType: 'callback', // Treat as callback request
            intent: intentAnalysis.intent,
            urgency: 'high'
          }
        };

      case 'greeting':
        // Existing user greeting - acknowledge and continue conversation
        return {
          route: 'greeting',
          reason: 'Returning user greeting',
          priority: 'medium',
          requiresResponse: true,
          metadata: {
            isReturningUser: true,
            intent: intentAnalysis.intent
          }
        };

      case 'question':
      case 'general':
      default:
        // Route to RAG agent for AI-powered response
        return {
          route: 'rag_agent',
          reason: 'General inquiry - route to RAG agent',
          priority: 'medium',
          requiresResponse: true,
          metadata: {
            intent: intentAnalysis.intent,
            confidence: intentAnalysis.confidence,
            keywords: intentAnalysis.keywords,
            conversationContext: conversationState.context.slice(-3) // Last 3 messages for context
          }
        };
    }
  }

  /**
   * Determine if message should trigger conversion opportunity
   */
  static shouldOfferConversion(
    message: WhatsAppMessage,
    conversationState: ConversationState,
    ragResponse?: { confidence: number }
  ): boolean {
    // Don't offer conversion if user just requested it
    const routing = this.routeMessage(message, conversationState);
    if (routing.route === 'conversion') {
      return false;
    }

    // Offer conversion if RAG confidence is low
    if (ragResponse && ragResponse.confidence < 0.6) {
      logger.info('Low RAG confidence - considering conversion offer', {
        confidence: ragResponse.confidence,
        from: message.from
      });
      return true;
    }

    // Offer conversion based on conversation length (after 3+ exchanges)
    if (conversationState.context.length >= 6) { // 3 exchanges = 6 messages
      logger.info('Long conversation - considering conversion offer', {
        contextLength: conversationState.context.length,
        from: message.from
      });
      return true;
    }

    // Check for business-related keywords that suggest sales opportunity
    const businessKeywords = [
      'price', 'cost', 'expensive', 'cheap', 'budget',
      'buy', 'purchase', 'order', 'service',
      'help', 'need', 'problem', 'issue',
      'compare', 'options', 'features'
    ];

    const hasBusinessKeywords = businessKeywords.some(keyword => 
      message.text.toLowerCase().includes(keyword)
    );

    if (hasBusinessKeywords) {
      logger.info('Business keywords detected - considering conversion offer', {
        from: message.from,
        text: message.text.substring(0, 100)
      });
      return true;
    }

    return false;
  }

  /**
   * Get routing statistics for monitoring
   */
  static getRoutingStats(decisions: RoutingDecision[]): Record<string, number> {
    const stats: Record<string, number> = {};
    
    decisions.forEach(decision => {
      stats[decision.route] = (stats[decision.route] || 0) + 1;
    });

    return stats;
  }
}

export const messageRouter = MessageRouter;