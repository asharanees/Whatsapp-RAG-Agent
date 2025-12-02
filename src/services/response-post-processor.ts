/**
 * Response Post-Processor Service
 * 
 * Applies personality adjustments and removes conversion language from RAG responses.
 * This service processes RAG-generated responses AFTER generation to maintain
 * separation between knowledge retrieval and personality application.
 * 
 * Requirements: 2.2, 2.4, 4.3, 4.4
 */

import { logger } from '../utils/logger';

/**
 * Configuration for response post-processing
 */
export interface PostProcessorConfig {
  removeConversionPrompts: boolean;
  maxLength?: number;
  personalityTone: 'professional' | 'friendly' | 'consultative';
}

/**
 * Default configuration for post-processing
 */
const DEFAULT_CONFIG: PostProcessorConfig = {
  removeConversionPrompts: true,
  personalityTone: 'friendly'
};

/**
 * Conversion language patterns to remove from responses
 * These phrases can trigger additional RAG loops or create unwanted behavior
 */
const CONVERSION_PATTERNS = [
  /while\s+I'?m\s+gathering/gi,
  /while\s+I\s+gather/gi,
  /let\s+me\s+schedule/gi,
  /would\s+you\s+like\s+to\s+schedule/gi,
  /would\s+you\s+like\s+to\s+book/gi,
  /shall\s+I\s+schedule/gi,
  /shall\s+I\s+book/gi,
  /I'?ll\s+schedule/gi,
  /I'?ll\s+book/gi,
  /booking\s+an?\s+appointment/gi,
  /scheduling\s+an?\s+appointment/gi,
  /let'?s\s+get\s+you\s+scheduled/gi,
  /let'?s\s+book\s+you\s+in/gi
];

/**
 * Third-party language patterns to remove from responses
 * These phrases make the bot sound like an external service rather than the business
 */
const THIRD_PARTY_PATTERNS = [
  // Generic helper phrases
  { pattern: /happy to help!\s*/gi, replacement: '' },
  
  // "Search results" and "information provided" references - WILDCARD PATTERNS
  { pattern: /according to (?:the )?(?:search )?results?,?\s*/gi, replacement: '' },
  { pattern: /according to (?:the )?information provided,?\s*/gi, replacement: '' },
  { pattern: /based on (?:the )?(?:search )?results?,?\s*/gi, replacement: '' },
  { pattern: /based on (?:the )?information provided,?\s*/gi, replacement: '' },
  
  // "The results/search results" with any verb - catches all variations
  { pattern: /(?:the )?(?:search )?results?\s+(?:do not|does not|don't|doesn't)\s+(?:provide|give|show|mention|include|contain|state|indicate|specify)\s*/gi, replacement: 'I don\'t have ' },
  { pattern: /however,?\s+(?:the )?(?:search )?results?\s+(?:do not|does not|don't|doesn't)\s+(?:provide|give|show|mention|include|contain)\s*/gi, replacement: 'However, I don\'t have ' },
  { pattern: /(?:the )?(?:search )?results?\s+(?:also\s+)?(?:show|indicate|mention|state|provide|suggest|describe|explain|note|confirm|reveal|display|list|outline|detail|focus on)\s+(?:that\s+)?/gi, replacement: '' },
  { pattern: /(?:the )?information provided\s+(?:shows?|indicates?|mentions?|states?|provides?|suggests?|describes?|explains?)\s+(?:that\s+)?/gi, replacement: '' },
  
  // Cleanup phrases
  { pattern: /\.\s+(?:The )?(?:search )?results?\s+(?:also\s+)?(?:mention|note|state|indicate|describe|show)[^.]+\.\s+/gi, replacement: '. ' },
  { pattern: /,\s+but (?:do not|don't|does not|doesn't)\s+give any details on[^.]+\./gi, replacement: '.' },
  { pattern: /however, the results indicate that\s+/gi, replacement: '' },
  { pattern: /\.\s+We offer ["'][^"']+["'] under the ["'][^"']+["'] section[^.]*\./gi, replacement: '.' },
  { pattern: /,\s+indicating that these are the primary service areas for the company\./gi, replacement: '.' },
  
  // "Website" references - convert to first person
  { pattern: /the website (?:offers|mentions|says|states|provides|describes|indicates|shows)\s+(?:that\s+)?/gi, replacement: 'We offer ' },
  { pattern: /according to (?:the website|our website),?\s*/gi, replacement: '' },
  { pattern: /based on (?:the website|our website),?\s*/gi, replacement: '' },
  
  // Third-person business references - convert to first person (ALL VARIATIONS)
  { pattern: /Sunshades & Shutters Ltd\.\s+(?:offers|provides|has|includes|features)/gi, replacement: 'We offer' },
  { pattern: /Sunshades & Shutters LTD\s+(?:offers|provides|has|includes|features)/gi, replacement: 'We offer' },
  { pattern: /Sunshades & Shutters\s+(?:offers|provides|has|includes|features)/gi, replacement: 'We offer' },
  { pattern: /Sunshades Shutters\s+(?:offers|provides|has|includes|features)/gi, replacement: 'We offer' },
  { pattern: /(?:some of )?the main (?:blind|shutter|product|service) types offered by Sunshades & Shutters(?:\s+Ltd\.?|\s+LTD)?\s+include:/gi, replacement: 'We offer:' },
  { pattern: /(?:blind|shutter|product|service) types offered by Sunshades & Shutters(?:\s+Ltd\.?|\s+LTD)?/gi, replacement: 'types we offer' },
  { pattern: /offered by Sunshades & Shutters(?:\s+Ltd\.?|\s+LTD)?/gi, replacement: 'we offer' },
  { pattern: /I could not find any information about Sunshades & Shutters providing/gi, replacement: 'We don\'t have information about' },
  { pattern: /about Sunshades & Shutters(?:\s+Ltd\.?|\s+LTD)?\s+providing/gi, replacement: 'about providing' },
  { pattern: /Sunshades & Shutters(?:\s+Ltd\.?|\s+LTD)?/gi, replacement: 'We' },
  
  // Fix broken grammar from replacements - WILDCARD PATTERNS
  { pattern: /The company We/gi, replacement: 'We' },
  { pattern: /We does not/gi, replacement: 'We do not' },
  { pattern: /We does/gi, replacement: 'We do' },
  { pattern: /We serves/gi, replacement: 'We serve' },
  { pattern: /We offers/gi, replacement: 'We offer' },
  { pattern: /We provides/gi, replacement: 'We provide' },
  { pattern: /We mentions/gi, replacement: 'We mention' },
  { pattern: /We includes/gi, replacement: 'We include' },
  { pattern: /We features/gi, replacement: 'We feature' },
  { pattern: /We contains/gi, replacement: 'We contain' },
  { pattern: /We has not/gi, replacement: 'We do not have' },
  { pattern: /We was/gi, replacement: 'We were' },
  
  // Third-person "they/their" to first-person "we/our" - COMPREHENSIVE
  { pattern: /\.\s+They have/gi, replacement: '. We have' },
  { pattern: /\.\s+They also/gi, replacement: '. We also' },
  { pattern: /\.\s+They mention/gi, replacement: '. We mention' },
  { pattern: /\.\s+They provide/gi, replacement: '. We provide' },
  { pattern: /\.\s+They offer/gi, replacement: '. We offer' },
  { pattern: /\.\s+They serve/gi, replacement: '. We serve' },
  { pattern: /\.\s+They include/gi, replacement: '. We include' },
  { pattern: /\.\s+They feature/gi, replacement: '. We feature' },
  { pattern: /\.\s+They can/gi, replacement: '. We can' },
  { pattern: /\.\s+They will/gi, replacement: '. We will' },
  { pattern: /\.\s+They are/gi, replacement: '. We are' },
  { pattern: /\.\s+They do/gi, replacement: '. We do' },
  { pattern: /where they can/gi, replacement: 'where we can' },
  { pattern: /that they serve/gi, replacement: 'that we serve' },
  { pattern: /that they handle/gi, replacement: 'that we handle' },
  { pattern: /that they provide/gi, replacement: 'that we provide' },
  { pattern: /that they offer/gi, replacement: 'that we offer' },
  { pattern: /and they serve/gi, replacement: 'and we serve' },
  { pattern: /but they do not give/gi, replacement: 'but we don\'t provide' },
  { pattern: /but they do not provide/gi, replacement: 'but we don\'t provide' },
  { pattern: /their locations/gi, replacement: 'our locations' },
  { pattern: /their services/gi, replacement: 'our services' },
  { pattern: /their products/gi, replacement: 'our products' },
  { pattern: /their offerings/gi, replacement: 'our offerings' },
  { pattern: /their areas/gi, replacement: 'our areas' },
  { pattern: /their website/gi, replacement: 'our website' },
  { pattern: /their business/gi, replacement: 'our business' },
  { pattern: /We requires/gi, replacement: 'We require' },
  
  // "The company" references - COMPREHENSIVE
  { pattern: /the company name\s+"[^"]+"\s+suggests\s+We/gi, replacement: 'We' },
  { pattern: /the company does not mention/gi, replacement: 'We don\'t currently have information about' },
  { pattern: /the company does not/gi, replacement: 'We don\'t' },
  { pattern: /the company has\s+"[^"]+"/gi, replacement: 'We have' },
  { pattern: /the company has\s+/gi, replacement: 'We have ' },
  { pattern: /the company also offers/gi, replacement: 'We also offer' },
  { pattern: /the company offers/gi, replacement: 'We offer' },
  { pattern: /the company also provides/gi, replacement: 'We also provide' },
  { pattern: /the company provides/gi, replacement: 'We provide' },
  { pattern: /the company can provide/gi, replacement: 'We can provide' },
  { pattern: /the company's name/gi, replacement: 'our name' },
  { pattern: /the company encourages/gi, replacement: 'We encourage' },
  
  // "We do not appear to" and similar uncertain phrases
  { pattern: /We do not appear to explicitly mention/gi, replacement: 'We don\'t currently have information about' },
  { pattern: /We do not appear to mention/gi, replacement: 'We don\'t currently have information about' },
  { pattern: /We do not explicitly mention/gi, replacement: 'We don\'t currently have information about' },
  { pattern: /does not appear to mention/gi, replacement: 'doesn\'t currently have information about' },
  
  // Mixed first/third person - "We...they" patterns
  { pattern: /However, they do charge/gi, replacement: 'However, we do charge' },
  { pattern: /However, they also/gi, replacement: 'However, we also' },
  { pattern: /\. they do charge/gi, replacement: '. We do charge' },
  { pattern: /\. they charge/gi, replacement: '. We charge' },
  { pattern: /customers are required/gi, replacement: 'Customers are required' },
  
  // Remove assumption/suggestion phrases - be direct (match to end of sentence)
  { pattern: /\.\s+This suggests[^.]+\./gi, replacement: '.' },
  { pattern: /This suggests[^.]+\./gi, replacement: '' },
  { pattern: /\.\s+This indicates[^.]+\./gi, replacement: '.' },
  { pattern: /This indicates[^.]+\./gi, replacement: '' },
  { pattern: /\.\s+This means[^.]+\./gi, replacement: '.' },
  { pattern: /This means[^.]+\./gi, replacement: '' },
  

  // Fix sentence fragments and incomplete thoughts
  { pattern: /\.\s+warranty information\.\s+/gi, replacement: '. ' },
  { pattern: /\s+warranty information\.\s+/gi, replacement: '. ' },
  { pattern: /\s+and that they\s+/gi, replacement: ' and we ' },
  { pattern: /\s+that they\s+/gi, replacement: ' We ' },
  { pattern: /,\s+but the exact details are not provided\./gi, replacement: '.' },
  { pattern: /,\s+but (?:the )?exact details (?:are )?not (?:provided|available|specified)\./gi, replacement: '.' },
  
  // Generic "they" references (catch remaining cases)
  { pattern: /they also offer/gi, replacement: 'We also offer' },
  { pattern: /they offer/gi, replacement: 'We offer' },
  { pattern: /they also provide/gi, replacement: 'We also provide' },
  { pattern: /they provide/gi, replacement: 'We provide' },
  { pattern: /they aim to/gi, replacement: 'We aim to' },
  { pattern: /they will send/gi, replacement: 'We will send' },
  { pattern: /they are designed/gi, replacement: 'They\'re designed' },
  { pattern: /they require/gi, replacement: 'We require' },
  { pattern: /they do not mention/gi, replacement: 'We don\'t mention' },
  { pattern: /they "handle/gi, replacement: 'We "handle' },
  { pattern: /they 'handle/gi, replacement: 'We \'handle' },
  
  // "We offer they" - broken sentence structure
  { pattern: /We offer they /gi, replacement: 'We ' },
  { pattern: /We do not charge.*?of their /gi, replacement: 'We do not charge any additional fees for installation of our ' },
  { pattern: /installation of their /gi, replacement: 'installation of our ' },
  
  // Source citations that sound third-party - MORE AGGRESSIVE
  { pattern: /\(Source:?\s*\d+\)/gi, replacement: '' },
  { pattern: /\(source:?\s*\d+\)/gi, replacement: '' },
  { pattern: /\[Source:?\s*\d+\]/gi, replacement: '' },
  { pattern: /\[source:?\s*\d+\]/gi, replacement: '' },
  { pattern: /Source:?\s*\d+:?/gi, replacement: '' },
  { pattern: /source:?\s*\d+:?/gi, replacement: '' },
  
  // Remove uncertain/verbose phrases
  { pattern: /I don't have specific details on\s+/gi, replacement: '' },
  { pattern: /,?\s*but they mention that\s+/gi, replacement: '. ' },
  { pattern: /Similar to [^,]+,\s+/gi, replacement: '' },
  
  // Remove verbose marketing phrases after the main answer
  { pattern: /\.\s+We offer they ["'][^"']+["'][^.]+\./gi, replacement: '.' },
  { pattern: /\.\s+We ["'][^"']+["'] and [^.]+as part of their [^.]+\./gi, replacement: '.' },
  { pattern: /\s+and ensure ["'][^"']+["'] as part of their [^.]+\./gi, replacement: '.' },
  { pattern: /\s+as part of their \d+-star service\./gi, replacement: '.' },
  { pattern: /\s+as part of our \d+-star service\./gi, replacement: '.' },
  
  // "We do not offer/provide" when it's about missing information (not actual services)
  // Only replace when followed by "any" which indicates lack of information
  { pattern: /We do not offer any finance options or discounts\./gi, replacement: 'We don\'t currently have information about finance options or discounts.' },
  { pattern: /We do not provide any information/gi, replacement: 'We don\'t currently have information' },
  
  // FINAL CLEANUP: Remove orphaned fragments created by previous replacements
  // These MUST run last after all other patterns have been applied
  { pattern: /\s+We have\.\s+We/gi, replacement: ' We' },
  { pattern: /\s+We offer\.\s+We/gi, replacement: ' We' },
  { pattern: /We have\.\s+We/gi, replacement: 'We' },
  { pattern: /We offer\.\s+We/gi, replacement: 'We' }
];

/**
 * Response Post-Processor Service
 * 
 * Processes RAG responses to apply personality and remove problematic language
 */
export class ResponsePostProcessor {
  /**
   * Process a RAG response with personality adjustments
   * 
   * @param ragResponse - The raw response from RAG
   * @param config - Post-processing configuration
   * @returns Processed response with personality applied
   */
  static process(ragResponse: string, config: Partial<PostProcessorConfig> = {}): string {
    const finalConfig = { ...DEFAULT_CONFIG, ...config };
    
    logger.info('Post-processing RAG response', {
      originalLength: ragResponse.length,
      config: finalConfig
    });

    let processed = ragResponse;

    // Step 1: Remove source references (Source 1, Source 2, etc.)
    processed = this.removeSourceReferences(processed);

    // Step 2: Remove third-party language that makes bot sound like external service
    processed = this.removeThirdPartyLanguage(processed);

    // Step 3: Remove conversion language if configured
    if (finalConfig.removeConversionPrompts) {
      processed = this.removeConversionLanguage(processed);
    }

    // Step 4: Apply personality tone adjustments
    processed = this.adjustTone(processed, finalConfig.personalityTone);

    // Step 5: Extract first clean sentence only (remove rambling)
    processed = this.extractFirstSentence(processed);

    // Step 6: Enforce RAG non-hallucination rules and fallback message
    processed = this.ensureRAGGrounding(processed);

    // Step 7: Apply length limit if specified
    if (finalConfig.maxLength && processed.length > finalConfig.maxLength) {
      processed = this.truncateResponse(processed, finalConfig.maxLength);
    }

    logger.info('Post-processing complete', {
      originalLength: ragResponse.length,
      processedLength: processed.length,
      conversionLanguageRemoved: processed !== ragResponse
    });

    return processed;
  }

  /**
   * Remove source references from response
   * Removes citations like (Source 1), (source 2), etc.
   * 
   * @param text - The text to process
   * @returns Text with source references removed
   */
  static removeSourceReferences(text: string): string {
    let cleaned = text;
    
    // Remove source citations in ALL possible formats - be aggressive
    cleaned = cleaned
      // Parentheses with optional colon
      .replace(/\(Source:?\s*\d+\)/gi, '')
      .replace(/\(source:?\s*\d+\)/gi, '')
      // Square brackets with optional colon
      .replace(/\[Source:?\s*\d+\]/gi, '')
      .replace(/\[source:?\s*\d+\]/gi, '')
      // Standalone with colon
      .replace(/Source:?\s*\d+:?\s*/gi, '')
      .replace(/source:?\s*\d+:?\s*/gi, '')
      // At end of sentences
      .replace(/\s*\(Source:?\s*\d+\)\s*\./gi, '.')
      .replace(/\s*\(source:?\s*\d+\)\s*\./gi, '.')
      // Multiple sources
      .replace(/\(Sources?:?\s*\d+(?:,\s*\d+)*\)/gi, '')
      .replace(/\(sources?:?\s*\d+(?:,\s*\d+)*\)/gi, '');
    
    // Clean up any double spaces or awkward punctuation left by removals
    cleaned = cleaned
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+\./g, '.')
      .replace(/\s+,/g, ',')
      .replace(/\.\s*\./g, '.')
      .replace(/\s+:/g, ':')
      .trim();
    
    return cleaned;
  }

  /**
   * Remove third-party language from response
   * 
   * Strips phrases that make the bot sound like an external service
   * rather than the business itself. Converts third-person references
   * to first-person voice.
   * 
   * @param text - The text to process
   * @returns Text with third-party language removed
   */
  static removeThirdPartyLanguage(text: string): string {
    let cleaned = text;
    let removedCount = 0;

    for (const { pattern, replacement } of THIRD_PARTY_PATTERNS) {
      const before = cleaned;
      cleaned = cleaned.replace(pattern, replacement);
      if (before !== cleaned) {
        removedCount++;
      }
    }

    // Clean up any double spaces or awkward punctuation left by removals
    cleaned = cleaned
      .replace(/\s{2,}/g, ' ')  // Multiple spaces to single space
      .replace(/\s+\./g, '.')    // Space before period
      .replace(/\s+,/g, ',')     // Space before comma
      .replace(/\.\s*\./g, '.')  // Double periods
      .trim();

    // Capitalize first letter if it became lowercase after removal
    if (cleaned.length > 0 && cleaned[0] === cleaned[0].toLowerCase()) {
      cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    }

    if (removedCount > 0) {
      logger.debug('Removed third-party language', {
        patternsRemoved: removedCount,
        originalLength: text.length,
        cleanedLength: cleaned.length
      });
    }

    return cleaned;
  }

  /**
   * Remove conversion-triggering language from response
   * 
   * Strips phrases that might trigger additional RAG queries or create loops.
   * This is critical for preventing recursive behavior.
   * 
   * @param text - The text to process
   * @returns Text with conversion language removed
   */
  static removeConversionLanguage(text: string): string {
    let cleaned = text;
    let removedCount = 0;

    for (const pattern of CONVERSION_PATTERNS) {
      const before = cleaned;
      cleaned = cleaned.replace(pattern, '');
      if (before !== cleaned) {
        removedCount++;
      }
    }

    // Clean up any double spaces or awkward punctuation left by removals
    cleaned = cleaned
      .replace(/\s{2,}/g, ' ')  // Multiple spaces to single space
      .replace(/\s+\./g, '.')    // Space before period
      .replace(/\s+,/g, ',')     // Space before comma
      .replace(/\.\s*\./g, '.')  // Double periods
      .trim();

    if (removedCount > 0) {
      logger.debug('Removed conversion language', {
        patternsRemoved: removedCount,
        originalLength: text.length,
        cleanedLength: cleaned.length
      });
    }

    return cleaned;
  }

  /**
   * Apply minimal personality tone adjustments
   * 
   * Adds subtle personality touches without dominating the response.
   * This is applied AFTER RAG generation to keep the RAG prompt minimal.
   * 
   * @param text - The text to adjust
   * @param tone - The personality tone to apply
   * @returns Text with tone adjustments
   */
  static adjustTone(text: string, tone: 'professional' | 'friendly' | 'consultative'): string {
    // Don't modify empty or very short responses
    if (!text || text.length < 10) {
      return text;
    }

    let adjusted = text;

    switch (tone) {
      case 'friendly':
        // Add friendly touches if not already present
        if (!this.hasGreeting(text)) {
          // Only add greeting to longer responses
          if (text.length > 50) {
            adjusted = this.addFriendlyGreeting(text);
          }
        }
        break;

      case 'professional':
        // Ensure professional language (minimal changes)
        adjusted = this.ensureProfessionalTone(text);
        break;

      case 'consultative':
        // Add consultative elements if appropriate
        adjusted = this.addConsultativeElements(text);
        break;
    }

    return adjusted;
  }

  /**
   * Truncate response to maximum length while preserving sentence boundaries
   * 
   * @param text - The text to truncate
   * @param maxLength - Maximum length in characters
   * @returns Truncated text
   */
  private static truncateResponse(text: string, maxLength: number): string {
    if (text.length <= maxLength) {
      return text;
    }

    // Try to truncate at sentence boundary
    const truncated = text.substring(0, maxLength);
    const lastPeriod = truncated.lastIndexOf('.');
    const lastQuestion = truncated.lastIndexOf('?');
    const lastExclamation = truncated.lastIndexOf('!');
    
    const lastSentenceEnd = Math.max(lastPeriod, lastQuestion, lastExclamation);

    if (lastSentenceEnd > maxLength * 0.7) {
      // If we can preserve at least 70% of content with sentence boundary
      return truncated.substring(0, lastSentenceEnd + 1).trim();
    }

    // Otherwise, hard truncate with ellipsis
    return truncated.trim() + '...';
  }

  /**
   * Check if text already has a greeting
   */
  private static hasGreeting(text: string): boolean {
    const greetingPatterns = [
      /^(hi|hello|hey|good\s+(morning|afternoon|evening))/i,
      /^(thanks|thank\s+you)/i
    ];

    return greetingPatterns.some(pattern => pattern.test(text.trim()));
  }

  /**
   * Add a friendly greeting to the response
   */
  private static addFriendlyGreeting(text: string): string {
    // Natural, first-person greeting that sounds like the business
    // Avoid generic "Happy to help!" which sounds automated
    return text; // Let the response speak for itself without adding generic greetings
  }

  /**
   * Ensure professional tone (minimal modifications)
   */
  private static ensureProfessionalTone(text: string): string {
    // Replace overly casual language with professional equivalents
    return text
      .replace(/\byeah\b/gi, 'yes')
      .replace(/\bnope\b/gi, 'no')
      .replace(/\bgonna\b/gi, 'going to')
      .replace(/\bwanna\b/gi, 'want to');
  }

  /**
   * Add consultative elements to response
   */
  private static addConsultativeElements(text: string): string {
    // For consultative tone, we keep it minimal
    // Just ensure the response is clear and helpful
    return text;
  }

  /**
   * Extract just the first clean sentence from the response.
   * This prevents rambling responses with multiple contradictory statements.
   * 
   * @param text - The text to process
   * @returns Just the first sentence
   */
  static extractFirstSentence(text: string): string {
    if (!text || text.trim().length === 0) {
      return text;
    }

    // Find the first sentence ending
    const firstPeriod = text.indexOf('.');
    const firstQuestion = text.indexOf('?');
    const firstExclamation = text.indexOf('!');

    // Get all valid sentence endings
    const endings = [firstPeriod, firstQuestion, firstExclamation].filter(pos => pos > 0);

    if (endings.length === 0) {
      // No sentence ending found, return as is
      return text.trim();
    }

    // Get the first sentence ending
    const firstEnding = Math.min(...endings);
    const firstSentence = text.substring(0, firstEnding + 1).trim();

    // Only return first sentence if it's substantial (more than 20 chars)
    if (firstSentence.length > 20) {
      logger.debug('Extracted first sentence only', {
        originalLength: text.length,
        extractedLength: firstSentence.length
      });
      return firstSentence;
    }

    // If first sentence is too short, return original
    return text.trim();
  }

  /**
   * Ensures the response contains no hallucinations.
   * If the response appears uncertain, empty, or lacks KB-derived content,
   * we replace it with the business-approved fallback message.
   * 
   * @param text - The text to validate
   * @returns Validated text or fallback message
   */
  static ensureRAGGrounding(text: string): string {
    const hallucinationPatterns = [
      /I (think|believe|assume)/i,
      /it (seems|looks like)/i,
      /probably/i,
      /maybe/i,
      /might be/i,
      /I'm not sure/i,
      /cannot confirm/i,
      /no information available/i,
      /I could not find any information/i,
      /I don't have information/i,
      /I don't have the exact/i,
      /I don't have specific/i,
      /I don't have any specific/i,
      /We do not explicitly mention/i,
      /We do not provide specific/i,
      /does not provide any information/i,
      /does not mention any/i,
      /but does not mention/i,
      /in the .* (table|column)/i,  // References to tables/columns that don't exist in chat
      /provided in the .* (table|column)/i,
      /see the (table|chart|diagram)/i
    ];

    // Check for messy responses that still have third-person language after post-processing
    const messyResponsePatterns = [
      /the company/i,
      /The company/,
      /We offer.*?the company/i,
      /We don't.*?The company/i,
      /We offer they/i,
      /We do not.*?they/i,
      /of their shutters/i,
      /of their blinds/i
    ];

    // Check for contradictory or confusing responses
    const confusingPatterns = [
      /We don't.*?\. .*?We offer.*?\. .*?I don't have/i,  // Contradictory statements
      /finance options.*?upfront payment.*?installation charges/i  // Mixing unrelated topics
    ];

    const isEmpty = !text || text.trim().length < 5;
    const looksUncertain = hallucinationPatterns.some(p => p.test(text));
    const isMessy = messyResponsePatterns.some(p => p.test(text));
    const isConfusing = confusingPatterns.some(p => p.test(text));

    if (isEmpty || looksUncertain || isMessy || isConfusing) {
      logger.warn('RAG response appears uncertain, messy, or confusing - using fallback', {
        isEmpty,
        looksUncertain,
        isMessy,
        isConfusing,
        originalText: text.substring(0, 150)
      });

      return "I'd be happy to get you the exact details! Let me arrange a free home consultation or a quick call-back where we can discuss this in detail.";
    }

    return text;
  }

  /**
   * Appends a gentle consultation or callback offer if not already added.
   * NOTE: This is currently disabled as buttons already provide CTA.
   * Enable only if you want text-based CTA in addition to buttons.
   * 
   * @param text - The text to potentially append to
   * @returns Text with optional consultation suggestion
   */
  static appendConsultationSuggestion(text: string): string {
    // Check if consultation/callback already mentioned
    const alreadyAdded = /consultation|call-?back|book|schedule/i.test(text);

    if (alreadyAdded) return text;

    // Only add if response is substantial (not just a fallback)
    if (text.length < 50) return text;

    return text.trim() +
      " If you'd like, I can also arrange a free home consultation or a quick call-back.";
  }
}
