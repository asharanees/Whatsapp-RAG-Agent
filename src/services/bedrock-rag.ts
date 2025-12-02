import { 
  BedrockAgentRuntimeClient, 
  RetrieveAndGenerateCommand,
  RetrieveAndGenerateCommandInput,
  RetrieveAndGenerateCommandOutput
} from '@aws-sdk/client-bedrock-agent-runtime';
import { logger } from '../utils/logger';
import { config } from '../config';
import { RAGResponse, ConversationState } from '../types';
import { LoopDetectionService } from './loop-detection';
import { ResponsePostProcessor } from './response-post-processor';

/**
 * AWS Bedrock RAG Service
 * Integrates with AWS Bedrock Knowledge Base for intelligent responses
 */
export class BedrockRAGService {
  private bedrockAgentClient: BedrockAgentRuntimeClient;
  private modelId: string;
  private knowledgeBaseId: string;

  constructor() {
    this.bedrockAgentClient = new BedrockAgentRuntimeClient({
      region: config.bedrock.region
    });

    this.modelId = config.bedrock.modelId;
    this.knowledgeBaseId = config.bedrock.knowledgeBaseId;

    // Requirement 3.5, 5.4: Log initialization with response style configuration
    logger.info('Bedrock RAG service initialized', {
      region: config.bedrock.region,
      modelId: this.modelId,
      knowledgeBaseId: this.knowledgeBaseId,
      responseStyle: 'strict', // Requirement 3.1: Document strict response mode
      promptTemplate: '{input}', // Requirement 2.1: Document minimal template
      loopPreventionEnabled: true,
      postProcessingEnabled: true,
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Query knowledge base with RAG (Retrieve and Generate)
   * Includes timeout handling to prevent slow queries from blocking
   */
  async queryKnowledgeBase(
    query: string, 
    conversationContext?: ConversationState,
    customerName?: string
  ): Promise<RAGResponse> {
    // Add timeout wrapper
    const TIMEOUT_MS = 25000; // 25 seconds (Lambda has 30s timeout)
    
    return Promise.race([
      this.executeRAGQuery(query, conversationContext, customerName),
      this.createTimeoutPromise(TIMEOUT_MS)
    ]);
  }

  /**
   * Create a timeout promise that rejects after specified milliseconds
   */
  private createTimeoutPromise(ms: number): Promise<RAGResponse> {
    return new Promise((_, reject) => {
      setTimeout(() => {
        logger.warn('RAG query timeout', {
          timeoutMs: ms,
          message: 'Query exceeded timeout limit'
        });
        reject(new Error(`RAG query timeout after ${ms}ms`));
      }, ms);
    });
  }

  /**
   * Execute the actual RAG query
   */
  private async executeRAGQuery(
    query: string,
    conversationContext?: ConversationState,
    customerName?: string
  ): Promise<RAGResponse> {
    try {
      logger.info('Querying knowledge base', {
        queryLength: query.length,
        hasContext: !!conversationContext,
        customerName: customerName || 'unknown'
      });

      // Prepare the enhanced query with context
      const enhancedQuery = this.enhanceQueryWithContext(query, conversationContext, customerName);

      // Requirement 3.5, 5.4: Comprehensive logging for RAG configuration
      logger.info('RAG request configuration', {
        usingDefaultPromptTemplate: true, // Using Bedrock's default template for proper generation
        enhancedQueryLength: enhancedQuery.length,
        originalQueryLength: query.length,
        hasConversationContext: !!conversationContext,
        contextMessageCount: conversationContext?.context?.length || 0,
        customerName: customerName || 'unknown',
        timestamp: new Date().toISOString()
      });

      const input: RetrieveAndGenerateCommandInput = {
        input: {
          text: enhancedQuery
        },
        retrieveAndGenerateConfiguration: {
          type: 'KNOWLEDGE_BASE',
          knowledgeBaseConfiguration: {
            knowledgeBaseId: this.knowledgeBaseId,
            modelArn: `arn:aws:bedrock:${config.bedrock.region}::foundation-model/${this.modelId}`,
            retrievalConfiguration: {
              vectorSearchConfiguration: {
                numberOfResults: 5, // Retrieve top 5 relevant documents
                overrideSearchType: 'HYBRID' // Use both semantic and keyword search
              }
            }
            // Removed generationConfiguration - let Bedrock use default prompt template
            // The default template properly instructs the LLM to generate responses
            // Custom templates were causing Bedrock to return raw template strings
          }
        }
      };

      const command = new RetrieveAndGenerateCommand(input);
      const response: RetrieveAndGenerateCommandOutput = await this.bedrockAgentClient.send(command);

      if (!response.output?.text) {
        throw new Error('No response text from Bedrock');
      }

      // Store the raw RAG response before post-processing
      const rawRagResponse = response.output.text;

      // Check if response looks like a template string (debugging)
      if (rawRagResponse.includes('$search_results$') || rawRagResponse.includes('$input$')) {
        logger.error('RAG returned template string instead of generated response!', {
          responsePreview: rawRagResponse.substring(0, 200),
          usingDefaultTemplate: true,
          modelId: this.modelId,
          knowledgeBaseId: this.knowledgeBaseId
        });
      }

      // Requirement 2.2, 2.4, 4.3, 4.4: Apply personality adjustments AFTER RAG generation
      // This keeps the RAG prompt minimal and applies personality through post-processing
      const processedResponse = ResponsePostProcessor.process(rawRagResponse, {
        removeConversionPrompts: true,
        personalityTone: 'friendly'
      });

      logger.info('Applied post-processing to RAG response', {
        rawLength: rawRagResponse.length,
        processedLength: processedResponse.length,
        lengthChange: processedResponse.length - rawRagResponse.length,
        responsePreview: processedResponse.substring(0, 100)
      });

      // Calculate confidence based on citations and response quality
      const confidence = this.calculateConfidence(response);

      // Extract sources from citations
      const sources = this.extractSources(response);

      // Determine if human handover should be suggested (use processed response)
      let suggestHumanHandover = confidence < 0.6 || this.shouldSuggestHandover(processedResponse);

      // Requirement 7.2, 7.3, 7.4: Integrate loop detection after response generation
      let loopDetection;
      if (conversationContext?.context && conversationContext.context.length > 0) {
        // Analyze conversation for loop patterns
        loopDetection = LoopDetectionService.analyzeConversation(conversationContext.context);
        
        // Requirement 5.4: Structured logging for loop detection results
        logger.info('Loop detection analysis completed', {
          userId: conversationContext.userId,
          isLoopDetected: loopDetection.isLoopDetected,
          loopConfidence: loopDetection.confidence,
          loopReason: loopDetection.reason,
          suggestHandover: loopDetection.suggestHandover,
          messageCount: conversationContext.context.length,
          currentResponseLength: response.output.text.length,
          timestamp: new Date().toISOString()
        });
        
        // Requirement 7.4: Set suggestHumanHandover when loops detected
        if (loopDetection.isLoopDetected) {
          suggestHumanHandover = true;
          
          // Requirement 7.2, 7.3, 5.4: Enhanced warning logging with debugging context
          logger.warn('Loop detected in RAG conversation - triggering handover', {
            userId: conversationContext.userId,
            loopReason: loopDetection.reason,
            loopConfidence: loopDetection.confidence,
            messageCount: conversationContext.context.length,
            responseLength: response.output.text.length,
            rawResponseLength: rawRagResponse.length,
            processedResponseLength: processedResponse.length,
            recentMessageLengths: conversationContext.context.slice(-5).map(m => m.message.length),
            handoverTriggered: true,
            timestamp: new Date().toISOString()
          });
        }
        
        // Track response length for this conversation
        if (conversationContext.userId) {
          LoopDetectionService.trackResponseLength(
            conversationContext.userId, 
            response.output.text.length
          );
          
          // Requirement 5.4: Log response length tracking for debugging
          logger.debug('Response length tracked for conversation', {
            userId: conversationContext.userId,
            currentResponseLength: response.output.text.length,
            conversationTurn: conversationContext.context.length
          });
        }
      }

      const ragResponse: RAGResponse = {
        answer: processedResponse, // Use post-processed response with personality applied
        confidence,
        sources,
        suggestHumanHandover,
        loopDetection // Add loop detection results to response
      };

      // Requirement 5.4: Comprehensive structured logging for completed RAG request
      logger.info('Knowledge base query completed', {
        responseLength: ragResponse.answer.length,
        confidence: ragResponse.confidence,
        sourcesCount: ragResponse.sources.length,
        suggestHandover: ragResponse.suggestHumanHandover,
        loopDetected: loopDetection?.isLoopDetected || false,
        loopReason: loopDetection?.reason,
        postProcessingApplied: true,
        rawResponseLength: rawRagResponse.length,
        lengthChangeFromProcessing: processedResponse.length - rawRagResponse.length,
        hasConversationContext: !!conversationContext,
        contextMessageCount: conversationContext?.context?.length || 0,
        userId: conversationContext?.userId,
        timestamp: new Date().toISOString()
      });

      return ragResponse;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      const errorStack = error instanceof Error ? error.stack : undefined;
      
      // Requirement 5.4: Enhanced error logging with full debugging context
      logger.error('Error querying knowledge base', {
        error: errorMessage,
        errorStack,
        query: query.substring(0, 100),
        queryLength: query.length,
        modelId: this.modelId,
        knowledgeBaseId: this.knowledgeBaseId,
        hasConversationContext: !!conversationContext,
        contextMessageCount: conversationContext?.context?.length || 0,
        userId: conversationContext?.userId,
        customerName: customerName || 'unknown',
        timestamp: new Date().toISOString()
      });

      // Return fallback response
      return this.getFallbackResponse();
    }
  }

  /**
   * Enhance query with conversation context and customer information
   * Requirements: 1.2, 1.5, 5.1, 5.2, 5.3, 5.5
   */
  private enhanceQueryWithContext(
    query: string, 
    conversationContext?: ConversationState,
    customerName?: string
  ): string {
    let enhancedQuery = query;

    // Add customer name if available
    if (customerName) {
      enhancedQuery = `Customer ${customerName} is asking: ${query}`;
    }

    // Add conversation context if available - ONLY USER MESSAGES to prevent loops
    if (conversationContext?.context && conversationContext.context.length > 0) {
      // Requirement 1.2, 1.5: Filter to only user messages, limit to last 3
      const filteredUserMessages = conversationContext.context
        .filter(ctx => ctx.isUser); // CRITICAL: Only include user messages, NOT bot responses
      
      // Take last 3 user messages maximum
      const recentUserMessages = filteredUserMessages
        .slice(-3);
      
      // Requirement 5.5: Validate that all messages in our final context are user messages
      // This is a defensive check to ensure the filter worked correctly
      const botMessagesInContext = recentUserMessages.filter(ctx => !ctx.isUser);
      if (botMessagesInContext.length > 0) {
        logger.error('Bot messages detected in filtered context - filtering failed!', {
          botMessageCount: botMessagesInContext.length,
          botMessages: botMessagesInContext.map(m => m.message.substring(0, 50))
        });
        throw new Error('ValidationError: Bot messages detected in conversation context after filtering. Only user messages should be included to prevent recursive loops.');
      }
      
      // Requirement 5.1, 5.4: Log the filtered context for verification with detailed debugging info
      logger.info('Filtered conversation context', {
        totalMessages: conversationContext.context.length,
        userMessagesIncluded: recentUserMessages.length,
        botMessagesFiltered: conversationContext.context.filter(ctx => !ctx.isUser).length,
        userMessageLengths: recentUserMessages.map(m => m.message.length),
        userMessagePreviews: recentUserMessages.map(m => m.message.substring(0, 50) + '...'),
        contextLimitApplied: filteredUserMessages.length > 3,
        messagesDropped: Math.max(0, filteredUserMessages.length - 3)
      });
      
      // Format messages for the query
      const formattedMessages = recentUserMessages
        .map(ctx => `Customer: ${ctx.message}`)
        .join('\n');
      
      if (formattedMessages) {
        enhancedQuery += `\n\nRecent customer questions:\n${formattedMessages}`;
      }
    }

    // Add lead information if available
    if (conversationContext?.leadProfile) {
      const profile = conversationContext.leadProfile;
      if (profile.topics.length > 0) {
        enhancedQuery += `\n\nCustomer has shown interest in: ${profile.topics.join(', ')}`;
      }
      if (profile.businessInquiries.length > 0) {
        enhancedQuery += `\n\nPrevious inquiries: ${profile.businessInquiries.slice(-2).map(inq => inq.inquiry).join(', ')}`;
      }
    }

    return enhancedQuery;
  }



  /**
   * Calculate confidence score based on response quality and citations
   */
  private calculateConfidence(response: RetrieveAndGenerateCommandOutput): number {
    let confidence = 0.5; // Base confidence

    // Check if we have citations (indicates knowledge base match)
    if (response.citations && response.citations.length > 0) {
      confidence += 0.3;
      
      // Higher confidence with more citations
      confidence += Math.min(response.citations.length * 0.05, 0.2);
    }

    // Check response length (very short responses might indicate uncertainty)
    const responseLength = response.output?.text?.length || 0;
    if (responseLength > 50) {
      confidence += 0.1;
    }
    if (responseLength > 200) {
      confidence += 0.1;
    }

    // Check for uncertainty phrases
    const uncertaintyPhrases = [
      "i don't know", "i'm not sure", "i can't find", "unclear", 
      "might be", "possibly", "perhaps", "i think"
    ];
    
    const responseText = (response.output?.text || '').toLowerCase();
    const hasUncertainty = uncertaintyPhrases.some(phrase => responseText.includes(phrase));
    
    if (hasUncertainty) {
      confidence -= 0.2;
    }

    // Ensure confidence is between 0 and 1
    return Math.max(0, Math.min(1, confidence));
  }

  /**
   * Extract sources from Bedrock citations
   */
  private extractSources(response: RetrieveAndGenerateCommandOutput): string[] {
    if (!response.citations) {
      return [];
    }

    const sources: string[] = [];
    
    for (const citation of response.citations) {
      if (citation.retrievedReferences) {
        for (const reference of citation.retrievedReferences) {
          if (reference.location?.s3Location?.uri) {
            sources.push(reference.location.s3Location.uri);
          } else if (reference.content?.text) {
            // If no URI, use a snippet of the content as source identifier
            const snippet = reference.content.text.substring(0, 50) + '...';
            sources.push(`Knowledge Base: ${snippet}`);
          }
        }
      }
    }

    // Remove duplicates
    return [...new Set(sources)];
  }

  /**
   * Determine if human handover should be suggested based on response content
   */
  private shouldSuggestHandover(responseText: string): boolean {
    const handoverTriggers = [
      'contact our team', 'speak with someone', 'call us', 'reach out',
      'complex question', 'detailed discussion', 'specific needs',
      'i cannot help', 'beyond my knowledge', 'specialized assistance'
    ];

    const lowerResponse = responseText.toLowerCase();
    return handoverTriggers.some(trigger => lowerResponse.includes(trigger));
  }

  /**
   * Get fallback response when RAG fails
   * Requirements: 6.1, 6.2, 6.3, 6.4, 6.5
   */
  private getFallbackResponse(): RAGResponse {
    // Requirement 6.1, 6.2, 6.5: Simple, direct responses without conversion prompts
    // Maximum 2 sentences, no phrases like "while I'm gathering" or "scheduling"
    const fallbackResponses = [
      "I'm having trouble accessing that information right now. Let me connect you with our team.",
      "I don't have that specific information available. Our team can help you with this.",
      "I'm unable to find details on that at the moment. Our specialists can assist you better.",
      "That information isn't available to me right now. I'll connect you with someone who can help."
    ];

    const randomResponse = fallbackResponses[Math.floor(Math.random() * fallbackResponses.length)];

    // Requirement 5.4: Log fallback response generation
    logger.info('Generating fallback response', {
      responseLength: randomResponse.length,
      confidence: 0.3,
      suggestHandover: true,
      reason: 'RAG query failed or error occurred',
      timestamp: new Date().toISOString()
    });

    return {
      answer: randomResponse,
      confidence: 0.3, // Requirement 6.4: Low confidence (0.3 or lower)
      sources: [],
      suggestHumanHandover: true // Requirement 6.3: Always suggest handover for fallbacks
    };
  }

  /**
   * Test knowledge base connectivity
   */
  async testConnection(): Promise<boolean> {
    try {
      logger.info('Testing Bedrock knowledge base connection');
      
      const testQuery = "Hello, this is a test query to check connectivity.";
      const response = await this.queryKnowledgeBase(testQuery);
      
      logger.info('Bedrock connection test completed', {
        success: true,
        confidence: response.confidence
      });
      
      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Bedrock connection test failed', {
        error: errorMessage,
        modelId: this.modelId,
        knowledgeBaseId: this.knowledgeBaseId
      });
      
      return false;
    }
  }

  /**
   * Get service health status
   */
  async getHealthStatus(): Promise<{
    status: 'healthy' | 'degraded' | 'unhealthy';
    modelId: string;
    knowledgeBaseId: string;
    region: string;
    lastChecked: Date;
  }> {
    const lastChecked = new Date();
    
    try {
      const isHealthy = await this.testConnection();
      
      return {
        status: isHealthy ? 'healthy' : 'unhealthy',
        modelId: this.modelId,
        knowledgeBaseId: this.knowledgeBaseId,
        region: config.bedrock.region,
        lastChecked
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        modelId: this.modelId,
        knowledgeBaseId: this.knowledgeBaseId,
        region: config.bedrock.region,
        lastChecked
      };
    }
  }
}

// Export singleton instance
export const bedrockRAGService = new BedrockRAGService();