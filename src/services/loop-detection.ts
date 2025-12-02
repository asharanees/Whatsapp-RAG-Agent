import { ConversationMessage } from '../types';
import { logger } from '../utils/logger';

/**
 * Result of loop detection analysis
 */
export interface LoopDetectionResult {
  isLoopDetected: boolean;
  confidence: number;
  reason: string;
  suggestHandover: boolean;
}

/**
 * Metrics tracked for each conversation
 */
interface LoopMetrics {
  conversationId: string;
  responseLengths: number[];
  averageLength: number;
  lengthGrowthRate: number;
  patternRepetitions: number;
  lastChecked: Date;
}

/**
 * In-memory cache for tracking loop metrics per conversation
 * Key: conversationId, Value: LoopMetrics
 */
const metricsCache = new Map<string, LoopMetrics>();

/**
 * TTL for cache entries (30 minutes)
 */
const CACHE_TTL_MS = 30 * 60 * 1000;

/**
 * Thresholds for loop detection
 */
const THRESHOLDS = {
  LENGTH_GROWTH_PERCENT: 50, // 50% increase triggers warning
  PATTERN_REPETITION_COUNT: 3, // 3 consecutive repetitions flag a loop
  MIN_RESPONSE_LENGTH: 50, // Minimum length to consider for growth analysis
};

/**
 * Service for detecting conversation loops and response pattern issues
 */
export class LoopDetectionService {
  /**
   * Analyze a conversation for loop patterns
   * @param messages - Array of conversation messages
   * @returns Loop detection result
   */
  static analyzeConversation(messages: ConversationMessage[]): LoopDetectionResult {
    if (!messages || messages.length === 0) {
      return {
        isLoopDetected: false,
        confidence: 0,
        reason: 'No messages to analyze',
        suggestHandover: false,
      };
    }

    // Extract bot responses only
    const botResponses = messages
      .filter(msg => !msg.isUser)
      .map(msg => msg.message);

    if (botResponses.length < 2) {
      return {
        isLoopDetected: false,
        confidence: 0,
        reason: 'Insufficient bot responses for analysis',
        suggestHandover: false,
      };
    }

    // Check for pattern repetition
    const patternDetected = this.detectPatternRepetition(botResponses);
    
    // Check for length growth
    const lengthGrowth = this.analyzeLengthGrowth(botResponses);

    // Determine if loop is detected
    const isLoopDetected = patternDetected || lengthGrowth.isGrowing;
    
    let reason = '';
    let confidence = 0;

    if (patternDetected) {
      reason = 'Repeated response patterns detected';
      confidence = 0.9;
    } else if (lengthGrowth.isGrowing) {
      reason = `Response length increased by ${lengthGrowth.growthPercent}%`;
      confidence = 0.7;
    }

    const result: LoopDetectionResult = {
      isLoopDetected,
      confidence,
      reason,
      suggestHandover: isLoopDetected,
    };

    if (isLoopDetected) {
      logger.warn('Loop detected in conversation', {
        reason,
        confidence,
        messageCount: messages.length,
        botResponseCount: botResponses.length,
      });
    }

    return result;
  }

  /**
   * Track response length for a conversation
   * @param conversationId - Unique conversation identifier
   * @param length - Length of the response
   */
  static trackResponseLength(conversationId: string, length: number): void {
    // Clean up expired cache entries
    this.cleanupCache();

    let metrics = metricsCache.get(conversationId);

    if (!metrics) {
      metrics = {
        conversationId,
        responseLengths: [],
        averageLength: 0,
        lengthGrowthRate: 0,
        patternRepetitions: 0,
        lastChecked: new Date(),
      };
    }

    // Add new length
    metrics.responseLengths.push(length);
    metrics.lastChecked = new Date();

    // Calculate average
    const sum = metrics.responseLengths.reduce((acc, len) => acc + len, 0);
    metrics.averageLength = sum / metrics.responseLengths.length;

    // Calculate growth rate if we have at least 2 responses
    if (metrics.responseLengths.length >= 2) {
      const previousLength = metrics.responseLengths[metrics.responseLengths.length - 2];
      const currentLength = length;
      
      if (previousLength >= THRESHOLDS.MIN_RESPONSE_LENGTH) {
        const growthPercent = ((currentLength - previousLength) / previousLength) * 100;
        metrics.lengthGrowthRate = growthPercent;

        // Log warning if growth exceeds threshold
        if (growthPercent > THRESHOLDS.LENGTH_GROWTH_PERCENT) {
          logger.warn('Response length growth detected', {
            conversationId,
            previousLength,
            currentLength,
            growthPercent: growthPercent.toFixed(2),
          });
        }
      }
    }

    // Update cache
    metricsCache.set(conversationId, metrics);

    logger.debug('Response length tracked', {
      conversationId,
      length,
      averageLength: metrics.averageLength.toFixed(2),
      totalResponses: metrics.responseLengths.length,
    });
  }

  /**
   * Detect if the same pattern appears repeatedly in responses
   * @param responses - Array of bot response strings
   * @returns True if pattern repetition detected
   */
  static detectPatternRepetition(responses: string[]): boolean {
    if (responses.length < THRESHOLDS.PATTERN_REPETITION_COUNT) {
      return false;
    }

    // Check last N responses for repetition
    const recentResponses = responses.slice(-THRESHOLDS.PATTERN_REPETITION_COUNT);
    
    // Normalize responses for comparison (lowercase, trim, remove extra whitespace)
    const normalizedResponses = recentResponses.map(r => 
      r.toLowerCase().trim().replace(/\s+/g, ' ')
    );

    // Check if all recent responses are identical or very similar
    const firstResponse = normalizedResponses[0];
    const allSame = normalizedResponses.every(r => r === firstResponse);

    if (allSame) {
      logger.warn('Identical response pattern detected', {
        repetitionCount: THRESHOLDS.PATTERN_REPETITION_COUNT,
        pattern: firstResponse.substring(0, 100), // Log first 100 chars
      });
      return true;
    }

    // Check for similar patterns (using similarity threshold)
    const similarityThreshold = 0.8;
    const similarities = normalizedResponses.map(r => 
      this.calculateSimilarity(firstResponse, r)
    );

    const allSimilar = similarities.every(sim => sim >= similarityThreshold);

    if (allSimilar) {
      logger.warn('Similar response pattern detected', {
        repetitionCount: THRESHOLDS.PATTERN_REPETITION_COUNT,
        averageSimilarity: (similarities.reduce((a, b) => a + b, 0) / similarities.length).toFixed(2),
      });
      return true;
    }

    return false;
  }

  /**
   * Get metrics for a specific conversation
   * @param conversationId - Unique conversation identifier
   * @returns Loop metrics or undefined if not found
   */
  static getMetrics(conversationId: string): LoopMetrics | undefined {
    return metricsCache.get(conversationId);
  }

  /**
   * Clear metrics for a specific conversation
   * @param conversationId - Unique conversation identifier
   */
  static clearMetrics(conversationId: string): void {
    metricsCache.delete(conversationId);
    logger.debug('Metrics cleared', { conversationId });
  }

  /**
   * Clear all cached metrics
   */
  static clearAllMetrics(): void {
    metricsCache.clear();
    logger.debug('All metrics cleared');
  }

  /**
   * Get all cached metrics (for monitoring/debugging)
   * @returns Map of all metrics
   */
  static getAllMetrics(): Map<string, LoopMetrics> {
    return new Map(metricsCache);
  }

  /**
   * Analyze length growth in responses
   * @param responses - Array of bot response strings
   * @returns Growth analysis result
   */
  private static analyzeLengthGrowth(responses: string[]): {
    isGrowing: boolean;
    growthPercent: number;
  } {
    if (responses.length < 2) {
      return { isGrowing: false, growthPercent: 0 };
    }

    const lengths = responses.map(r => r.length);
    const lastLength = lengths[lengths.length - 1];
    const previousLength = lengths[lengths.length - 2];

    if (previousLength < THRESHOLDS.MIN_RESPONSE_LENGTH) {
      return { isGrowing: false, growthPercent: 0 };
    }

    const growthPercent = ((lastLength - previousLength) / previousLength) * 100;
    const isGrowing = growthPercent > THRESHOLDS.LENGTH_GROWTH_PERCENT;

    return { isGrowing, growthPercent };
  }

  /**
   * Calculate similarity between two strings using simple character overlap
   * @param str1 - First string
   * @param str2 - Second string
   * @returns Similarity score between 0 and 1
   */
  private static calculateSimilarity(str1: string, str2: string): number {
    if (str1 === str2) return 1;
    if (str1.length === 0 || str2.length === 0) return 0;

    // Simple character-based similarity
    const longer = str1.length > str2.length ? str1 : str2;
    const shorter = str1.length > str2.length ? str2 : str1;

    if (longer.length === 0) return 1;

    // Count matching characters in order
    let matches = 0;
    let shorterIndex = 0;

    for (let i = 0; i < longer.length && shorterIndex < shorter.length; i++) {
      if (longer[i] === shorter[shorterIndex]) {
        matches++;
        shorterIndex++;
      }
    }

    return matches / longer.length;
  }

  /**
   * Clean up expired cache entries
   */
  private static cleanupCache(): void {
    const now = new Date();
    const expiredKeys: string[] = [];

    metricsCache.forEach((metrics, key) => {
      const age = now.getTime() - metrics.lastChecked.getTime();
      if (age > CACHE_TTL_MS) {
        expiredKeys.push(key);
      }
    });

    expiredKeys.forEach(key => {
      metricsCache.delete(key);
      logger.debug('Expired metrics removed', { conversationId: key });
    });

    if (expiredKeys.length > 0) {
      logger.info('Cache cleanup completed', { removedCount: expiredKeys.length });
    }
  }
}
