import { logger } from '../utils/logger';
import { WhatsAppMessage, ConversationState, ConversionOpportunity, RAGResponse } from '../types';
import { messageParser } from './message-parser';

/**
 * Conversion Opportunity Detection Service
 * Analyzes conversations to identify sales opportunities and conversion moments
 */

export interface ConversionSignal {
  type: 'pricing' | 'comparison' | 'urgency' | 'decision' | 'problem' | 'interest' | 'objection';
  strength: 'weak' | 'medium' | 'strong';
  keywords: string[];
  context: string;
}

export interface ConversionAnalysis {
  shouldOffer: boolean;
  confidence: number;
  recommendedType: 'callback' | 'appointment' | 'both';
  urgency: 'low' | 'medium' | 'high';
  signals: ConversionSignal[];
  reasoning: string;
}

export class ConversionDetectorService {
  
  /**
   * Analyze conversation for conversion opportunities
   */
  static analyzeConversionOpportunity(
    message: WhatsAppMessage,
    conversationState: ConversationState,
    ragResponse?: RAGResponse
  ): ConversionAnalysis {
    logger.debug('Analyzing conversion opportunity', {
      from: message.from,
      messageLength: message.text.length,
      hasRAGResponse: !!ragResponse,
      contextLength: conversationState.context.length
    });

    // Detect conversion signals in the message
    const signals = this.detectConversionSignals(message.text);
    
    // Analyze conversation context
    const contextAnalysis = this.analyzeConversationContext(conversationState);
    
    // Analyze RAG response if available
    const ragAnalysis = ragResponse ? this.analyzeRAGResponse(ragResponse) : null;
    
    // Calculate overall conversion score
    const conversionScore = this.calculateConversionScore(signals, contextAnalysis, ragAnalysis);
    
    // Determine recommendation
    const recommendation = this.determineConversionRecommendation(
      signals, 
      conversionScore, 
      conversationState
    );

    const analysis: ConversionAnalysis = {
      shouldOffer: conversionScore.shouldOffer,
      confidence: conversionScore.confidence,
      recommendedType: recommendation.type,
      urgency: recommendation.urgency,
      signals,
      reasoning: this.generateReasoning(signals, conversionScore, recommendation)
    };

    logger.info('Conversion analysis completed', {
      from: message.from,
      shouldOffer: analysis.shouldOffer,
      confidence: analysis.confidence,
      recommendedType: analysis.recommendedType,
      signalsCount: signals.length
    });

    return analysis;
  }

  /**
   * Detect conversion signals in message text
   */
  private static detectConversionSignals(messageText: string): ConversionSignal[] {
    const text = messageText.toLowerCase();
    const signals: ConversionSignal[] = [];

    // Pricing signals
    const pricingKeywords = [
      'price', 'cost', 'expensive', 'cheap', 'budget', 'afford', 'money',
      'fee', 'rate', 'charge', 'payment', 'pricing', 'quote', 'estimate',
      'how much', 'what does it cost', 'pricing information'
    ];
    if (this.containsKeywords(text, pricingKeywords)) {
      signals.push({
        type: 'pricing',
        strength: this.getSignalStrength(text, pricingKeywords),
        keywords: this.getMatchedKeywords(text, pricingKeywords),
        context: 'Customer inquiring about pricing'
      });
    }

    // Comparison signals
    const comparisonKeywords = [
      'compare', 'versus', 'vs', 'better', 'best', 'alternative', 'option',
      'choice', 'different', 'which one', 'recommend'
    ];
    if (this.containsKeywords(text, comparisonKeywords)) {
      signals.push({
        type: 'comparison',
        strength: this.getSignalStrength(text, comparisonKeywords),
        keywords: this.getMatchedKeywords(text, comparisonKeywords),
        context: 'Customer comparing options'
      });
    }

    // Urgency signals
    const urgencyKeywords = [
      'urgent', 'asap', 'quickly', 'soon', 'immediately', 'rush', 'deadline',
      'need now', 'right away', 'today', 'tomorrow'
    ];
    if (this.containsKeywords(text, urgencyKeywords)) {
      signals.push({
        type: 'urgency',
        strength: 'strong',
        keywords: this.getMatchedKeywords(text, urgencyKeywords),
        context: 'Customer has urgent needs'
      });
    }

    // Decision signals
    const decisionKeywords = [
      'decide', 'decision', 'choose', 'select', 'pick', 'go with',
      'ready to', 'want to buy', 'purchase', 'get started'
    ];
    if (this.containsKeywords(text, decisionKeywords)) {
      signals.push({
        type: 'decision',
        strength: 'strong',
        keywords: this.getMatchedKeywords(text, decisionKeywords),
        context: 'Customer ready to make decision'
      });
    }

    // Problem signals
    const problemKeywords = [
      'problem', 'issue', 'trouble', 'difficulty', 'challenge', 'struggle',
      'pain', 'frustration', 'help', 'solve', 'fix'
    ];
    if (this.containsKeywords(text, problemKeywords)) {
      signals.push({
        type: 'problem',
        strength: this.getSignalStrength(text, problemKeywords),
        keywords: this.getMatchedKeywords(text, problemKeywords),
        context: 'Customer has problems to solve'
      });
    }

    // Interest signals
    const interestKeywords = [
      'interested', 'curious', 'tell me more', 'learn more', 'details',
      'information', 'explain', 'how does', 'what about'
    ];
    if (this.containsKeywords(text, interestKeywords)) {
      signals.push({
        type: 'interest',
        strength: this.getSignalStrength(text, interestKeywords),
        keywords: this.getMatchedKeywords(text, interestKeywords),
        context: 'Customer showing interest'
      });
    }

    // Objection signals
    const objectionKeywords = [
      'but', 'however', 'concern', 'worried', 'not sure', 'doubt',
      'hesitant', 'think about it', 'maybe later'
    ];
    if (this.containsKeywords(text, objectionKeywords)) {
      signals.push({
        type: 'objection',
        strength: this.getSignalStrength(text, objectionKeywords),
        keywords: this.getMatchedKeywords(text, objectionKeywords),
        context: 'Customer has objections or concerns'
      });
    }

    return signals;
  }

  /**
   * Analyze conversation context for conversion readiness
   */
  private static analyzeConversationContext(conversationState: ConversationState): {
    messageCount: number;
    engagementLevel: 'low' | 'medium' | 'high';
    topicConsistency: number;
    timeSpent: number;
  } {
    const messageCount = conversationState.context.length;
    const leadProfile = conversationState.leadProfile;

    // Calculate engagement level
    let engagementLevel: 'low' | 'medium' | 'high' = 'low';
    if (messageCount >= 8) engagementLevel = 'high';
    else if (messageCount >= 4) engagementLevel = 'medium';

    // Calculate topic consistency (how focused the conversation is)
    const topicConsistency = leadProfile?.topics.length ? 
      Math.min(leadProfile.topics.length / messageCount, 1) : 0;

    // Calculate time spent (rough estimate based on message count)
    const timeSpent = messageCount * 30; // Assume 30 seconds per message

    return {
      messageCount,
      engagementLevel,
      topicConsistency,
      timeSpent
    };
  }

  /**
   * Analyze RAG response for conversion indicators
   */
  private static analyzeRAGResponse(ragResponse: RAGResponse): {
    confidence: number;
    suggestsHandover: boolean;
    hasBusinessInfo: boolean;
  } {
    return {
      confidence: ragResponse.confidence,
      suggestsHandover: ragResponse.suggestHumanHandover,
      hasBusinessInfo: ragResponse.sources.length > 0
    };
  }

  /**
   * Calculate overall conversion score
   */
  private static calculateConversionScore(
    signals: ConversionSignal[],
    contextAnalysis: any,
    ragAnalysis: any
  ): { shouldOffer: boolean; confidence: number } {
    let score = 0;
    let maxScore = 100;

    // Signal scoring
    signals.forEach(signal => {
      switch (signal.type) {
        case 'decision':
          score += signal.strength === 'strong' ? 40 : 25;
          break;
        case 'urgency':
          score += 35;
          break;
        case 'pricing':
          score += signal.strength === 'strong' ? 30 : 20;
          break;
        case 'comparison':
          score += signal.strength === 'strong' ? 25 : 15;
          break;
        case 'problem':
          score += signal.strength === 'strong' ? 20 : 10;
          break;
        case 'interest':
          score += signal.strength === 'strong' ? 15 : 8;
          break;
        case 'objection':
          score -= 10; // Objections reduce conversion readiness
          break;
      }
    });

    // Context scoring
    switch (contextAnalysis.engagementLevel) {
      case 'high':
        score += 20;
        break;
      case 'medium':
        score += 10;
        break;
    }

    // RAG analysis scoring
    if (ragAnalysis) {
      if (ragAnalysis.confidence < 0.5) score += 15; // Low confidence suggests need for human help
      if (ragAnalysis.suggestsHandover) score += 25;
      if (ragAnalysis.hasBusinessInfo) score += 10;
    }

    const confidence = Math.min(score / maxScore, 1);
    const shouldOffer = score >= 20; // Lowered threshold for offering conversion (especially for pricing)

    return { shouldOffer, confidence };
  }

  /**
   * Determine conversion recommendation
   */
  private static determineConversionRecommendation(
    signals: ConversionSignal[],
    conversionScore: any,
    conversationState: ConversationState
  ): { type: 'callback' | 'appointment' | 'both'; urgency: 'low' | 'medium' | 'high' } {
    const hasUrgency = signals.some(s => s.type === 'urgency');
    const hasDecision = signals.some(s => s.type === 'decision');
    const hasPricing = signals.some(s => s.type === 'pricing');
    const hasComparison = signals.some(s => s.type === 'comparison');

    // Determine urgency
    let urgency: 'low' | 'medium' | 'high' = 'low';
    if (hasUrgency) urgency = 'high';
    else if (hasDecision || hasPricing) urgency = 'medium';

    // Determine type
    let type: 'callback' | 'appointment' | 'both' = 'callback';
    
    if (hasDecision && (hasPricing || hasComparison)) {
      type = 'both'; // Offer both options for ready buyers
    } else if (hasUrgency || conversionScore.confidence > 0.7) {
      type = 'callback'; // Urgent needs or high confidence = callback
    } else if (conversationState.context.length >= 6) {
      type = 'appointment'; // Long conversations = appointment
    }

    return { type, urgency };
  }

  /**
   * Generate reasoning for the conversion analysis
   */
  private static generateReasoning(
    signals: ConversionSignal[],
    conversionScore: any,
    recommendation: any
  ): string {
    const reasons: string[] = [];

    if (signals.length === 0) {
      return 'No strong conversion signals detected in the message.';
    }

    signals.forEach(signal => {
      switch (signal.type) {
        case 'decision':
          reasons.push('Customer showing decision-making intent');
          break;
        case 'urgency':
          reasons.push('Customer has urgent needs');
          break;
        case 'pricing':
          reasons.push('Customer inquiring about pricing');
          break;
        case 'comparison':
          reasons.push('Customer comparing options');
          break;
        case 'problem':
          reasons.push('Customer has problems to solve');
          break;
        case 'interest':
          reasons.push('Customer showing interest');
          break;
        case 'objection':
          reasons.push('Customer has concerns to address');
          break;
      }
    });

    return reasons.join(', ');
  }

  /**
   * Helper methods
   */
  private static containsKeywords(text: string, keywords: string[]): boolean {
    return keywords.some(keyword => text.includes(keyword));
  }

  private static getMatchedKeywords(text: string, keywords: string[]): string[] {
    return keywords.filter(keyword => text.includes(keyword));
  }

  private static getSignalStrength(text: string, keywords: string[]): 'weak' | 'medium' | 'strong' {
    const matchCount = this.getMatchedKeywords(text, keywords).length;
    if (matchCount >= 3) return 'strong';
    if (matchCount >= 2) return 'medium';
    return 'weak';
  }

  /**
   * Get conversion opportunity for lead tracking
   */
  static createConversionOpportunity(
    analysis: ConversionAnalysis,
    message: WhatsAppMessage
  ): ConversionOpportunity {
    return {
      type: analysis.recommendedType,
      confidence: analysis.confidence,
      reason: analysis.reasoning,
      suggestedMessage: this.generateConversionMessage(analysis)
    };
  }

  /**
   * Generate conversion message based on analysis
   */
  private static generateConversionMessage(analysis: ConversionAnalysis): string {
    const { recommendedType, urgency, signals } = analysis;

    const hasUrgency = signals.some(s => s.type === 'urgency');
    const hasPricing = signals.some(s => s.type === 'pricing');
    const hasDecision = signals.some(s => s.type === 'decision');

    if (recommendedType === 'both') {
      if (hasUrgency) {
        return "I can see this is urgent for you. Would you prefer a quick call back today, or would you like to book a consultation to discuss everything in detail?";
      } else if (hasDecision) {
        return "It sounds like you're ready to move forward! Would you like to schedule a consultation to finalize everything, or would you prefer someone to call you back first?";
      } else if (hasPricing) {
        return "For accurate pricing tailored to your needs, I'd recommend speaking with our team. Would you like to book a consultation or request a callback?";
      } else {
        return "Would you like to schedule a consultation to discuss this in detail, or would you prefer someone to call you back at your convenience?";
      }
    } else if (recommendedType === 'callback') {
      if (hasUrgency) {
        return "I understand this is urgent. Let me have someone call you back as soon as possible to help you with this.";
      } else if (hasPricing) {
        return "For detailed pricing information tailored to your specific needs, I'd recommend speaking with one of our specialists. Would you like someone to call you back?";
      } else {
        return "Would you like someone to call you back to discuss this further?";
      }
    } else { // appointment
      if (hasDecision) {
        return "It sounds like you're ready to get started! Would you like to schedule a consultation to discuss the next steps?";
      } else if (hasPricing) {
        return "For accurate pricing information, I'd recommend booking a consultation where we can discuss your specific requirements in detail.";
      } else {
        return "Would you like to schedule a consultation to explore this in more detail?";
      }
    }
  }

  /**
   * Check if RAG response indicates missing information (like pricing)
   * This helps trigger conversion opportunities when bot can't answer
   */
  static detectMissingInformation(ragResponse: RAGResponse): boolean {
    const lowerAnswer = ragResponse.answer.toLowerCase();
    
    const missingInfoIndicators = [
      'don\'t have',
      'not available',
      'unable to find',
      'cannot provide',
      'no information',
      'not specified',
      'contact our team',
      'speak with',
      'call us'
    ];
    
    return missingInfoIndicators.some(indicator => lowerAnswer.includes(indicator));
  }
}

export const conversionDetector = ConversionDetectorService;