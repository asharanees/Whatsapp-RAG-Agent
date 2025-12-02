import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { 
  DynamoDBDocumentClient, 
  GetCommand, 
  PutCommand, 
  UpdateCommand,
  DeleteCommand 
} from '@aws-sdk/lib-dynamodb';
import { logger } from '../utils/logger';
import { config } from '../config';
import { ConversationState, CustomerProfile, ConversationMessage } from '../types';
import { generateId } from '../utils/crypto';

/**
 * Conversation State Management Service
 * Handles persistence and retrieval of conversation state in DynamoDB
 */
export class ConversationStateService {
  private client: DynamoDBDocumentClient;
  private tableName: string;

  constructor() {
    const dynamoClient = new DynamoDBClient({ 
      region: config.bedrock.region 
    });
    this.client = DynamoDBDocumentClient.from(dynamoClient);
    this.tableName = config.dynamodb.conversationsTable;
  }

  /**
   * Get conversation state for a user
   */
  async getConversationState(userId: string): Promise<ConversationState | null> {
    try {
      logger.debug('Getting conversation state', { userId, tableName: this.tableName });

      const command = new GetCommand({
        TableName: this.tableName,
        Key: { userId }
      });

      const result = await this.client.send(command);

      if (!result.Item) {
        logger.debug('No conversation state found', { userId });
        return null;
      }

      const state = result.Item as ConversationState;
      
      // Convert date strings back to Date objects
      if (state.lastActivity && typeof state.lastActivity === 'string') {
        state.lastActivity = new Date(state.lastActivity);
      }
      
      if (state.closedAt && typeof state.closedAt === 'string') {
        state.closedAt = new Date(state.closedAt);
      }
      
      if (state.lastUserMessageAt && typeof state.lastUserMessageAt === 'string') {
        state.lastUserMessageAt = new Date(state.lastUserMessageAt);
      }
      
      if (state.leadProfile?.firstContactDate && typeof state.leadProfile.firstContactDate === 'string') {
        state.leadProfile.firstContactDate = new Date(state.leadProfile.firstContactDate);
      }

      logger.debug('Conversation state retrieved', { 
        userId, 
        contextLength: state.context?.length || 0,
        hasLeadProfile: !!state.leadProfile
      });

      return state;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error getting conversation state', {
        error: errorMessage,
        userId,
        tableName: this.tableName
      });
      return null;
    }
  }

  /**
   * Create new conversation state for a user
   */
  async createConversationState(userId: string): Promise<ConversationState> {
    const newState: ConversationState = {
      userId,
      currentMode: 'bot',
      context: [],
      lastActivity: new Date(),
      conversationStatus: 'active',
      lastUserMessageAt: new Date()
    };

    try {
      logger.info('Creating new conversation state', { userId });

      // Convert Date objects to ISO strings for DynamoDB
      const stateForDB = {
        ...newState,
        lastActivity: newState.lastActivity.toISOString(),
        lastUserMessageAt: newState.lastUserMessageAt?.toISOString()
      };

      const command = new PutCommand({
        TableName: this.tableName,
        Item: stateForDB,
        ConditionExpression: 'attribute_not_exists(userId)' // Only create if doesn't exist
      });

      await this.client.send(command);

      logger.info('Conversation state created', { userId });
      return newState;
    } catch (error: any) {
      // If item already exists, get the existing state
      if (error.name === 'ConditionalCheckFailedException') {
        logger.debug('Conversation state already exists, retrieving', { userId });
        const existingState = await this.getConversationState(userId);
        return existingState || newState;
      }

      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error creating conversation state', {
        error: errorMessage,
        userId
      });
      
      // Return the new state even if save failed (for graceful degradation)
      return newState;
    }
  }

  /**
   * Update conversation state
   */
  async updateConversationState(state: ConversationState): Promise<boolean> {
    try {
      logger.debug('Updating conversation state', { 
        userId: state.userId,
        contextLength: state.context.length
      });

      // Update last activity
      state.lastActivity = new Date();

      // Convert Date objects to ISO strings for DynamoDB
      const stateForDB = {
        ...state,
        lastActivity: state.lastActivity.toISOString(),
        ...(state.closedAt && { closedAt: state.closedAt.toISOString() }),
        ...(state.lastUserMessageAt && { lastUserMessageAt: state.lastUserMessageAt.toISOString() }),
        ...(state.leadProfile?.firstContactDate && {
          leadProfile: {
            ...state.leadProfile,
            firstContactDate: state.leadProfile.firstContactDate.toISOString()
          }
        })
      };

      const command = new PutCommand({
        TableName: this.tableName,
        Item: stateForDB
      });

      await this.client.send(command);

      logger.debug('Conversation state updated', { userId: state.userId });
      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error updating conversation state', {
        error: errorMessage,
        userId: state.userId
      });
      return false;
    }
  }

  /**
   * Add message to conversation context
   */
  async addMessageToContext(
    userId: string, 
    message: string, 
    isUser: boolean = true,
    messageId?: string
  ): Promise<boolean> {
    try {
      const contextEntry: ConversationMessage = {
        timestamp: new Date().toISOString(),
        message: message.substring(0, 500), // Limit message length in context
        isUser,
        messageId: messageId || generateId() // Use provided messageId or generate new one
      };

      const command = new UpdateCommand({
        TableName: this.tableName,
        Key: { userId },
        UpdateExpression: 'SET #context = list_append(if_not_exists(#context, :empty_list), :new_message), lastActivity = :now',
        ExpressionAttributeNames: {
          '#context': 'context'
        },
        ExpressionAttributeValues: {
          ':new_message': [contextEntry],
          ':empty_list': [],
          ':now': new Date().toISOString()
        }
      });

      await this.client.send(command);

      // Keep context size manageable (last 20 messages)
      await this.trimContext(userId, 20);

      logger.debug('Message added to context', { 
        userId, 
        isUser, 
        messageLength: message.length 
      });
      
      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error adding message to context', {
        error: errorMessage,
        userId
      });
      return false;
    }
  }

  /**
   * Trim conversation context to keep it manageable
   */
  private async trimContext(userId: string, maxMessages: number): Promise<void> {
    try {
      const state = await this.getConversationState(userId);
      if (!state || !state.context || state.context.length <= maxMessages) {
        return;
      }

      // Keep only the last N messages
      const trimmedContext = state.context.slice(-maxMessages);

      const command = new UpdateCommand({
        TableName: this.tableName,
        Key: { userId },
        UpdateExpression: 'SET #context = :trimmed_context',
        ExpressionAttributeNames: {
          '#context': 'context'
        },
        ExpressionAttributeValues: {
          ':trimmed_context': trimmedContext
        }
      });

      await this.client.send(command);

      logger.debug('Context trimmed', { 
        userId, 
        originalLength: state.context.length,
        trimmedLength: trimmedContext.length
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error trimming context', { error: errorMessage, userId });
    }
  }

  /**
   * Update lead profile information
   */
  async updateLeadProfile(userId: string, profileUpdate: Partial<CustomerProfile>): Promise<boolean> {
    try {
      logger.info('Updating lead profile', { 
        userId, 
        hasName: !!profileUpdate.name,
        hasTopics: !!profileUpdate.topics?.length
      });

      // First get the current state to merge with updates
      let currentState = await this.getConversationState(userId);
      
      // If no conversation state exists, create it first
      if (!currentState) {
        logger.info('No conversation state found, creating new one', { userId });
        currentState = await this.createConversationState(userId);
        await this.initializeLeadProfile(userId, userId);
        // Refresh the state after initialization
        currentState = await this.getConversationState(userId);
      }

      // If still no lead profile, initialize it
      if (!currentState?.leadProfile) {
        logger.info('No lead profile found, initializing', { userId });
        await this.initializeLeadProfile(userId, userId);
        // Refresh the state after initialization
        currentState = await this.getConversationState(userId);
      }

      if (!currentState || !currentState.leadProfile) {
        logger.error('Failed to initialize conversation state or lead profile', { userId });
        return false;
      }

      // Merge the updates with existing profile
      const updatedProfile = {
        ...currentState.leadProfile,
        ...profileUpdate
      };

      // Convert Date objects to ISO strings for DynamoDB
      const profileForDB: any = { ...updatedProfile };
      if (profileForDB.firstContactDate) {
        if (profileForDB.firstContactDate instanceof Date) {
          profileForDB.firstContactDate = profileForDB.firstContactDate.toISOString();
        } else if (typeof profileForDB.firstContactDate === 'string') {
          // Already a string, keep as is
        }
      }

      // Update the entire leadProfile object
      const command = new UpdateCommand({
        TableName: this.tableName,
        Key: { userId },
        UpdateExpression: 'SET leadProfile = :profile, lastActivity = :lastActivity',
        ExpressionAttributeValues: {
          ':profile': profileForDB,
          ':lastActivity': new Date().toISOString()
        }
      });

      await this.client.send(command);

      logger.info('Lead profile updated successfully', { 
        userId,
        updatedFields: Object.keys(profileUpdate),
        name: profileForDB.name,
        hasFirstContactDate: !!profileForDB.firstContactDate
      });

      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error updating lead profile', {
        error: errorMessage,
        userId
      });
      return false;
    }
  }

  /**
   * Initialize lead profile for new user
   */
  async initializeLeadProfile(userId: string, phoneNumber: string): Promise<boolean> {
    try {
      const leadProfile: CustomerProfile = {
        id: generateId(),
        phoneNumber,
        firstContactDate: new Date(),
        conversationSummary: '',
        topics: [],
        interests: [],
        leadStatus: 'new',
        businessInquiries: [],
        appointmentLinksShared: 0,
        callBackRequests: [],
        conversionOpportunities: []
      };

      // Convert Date objects to ISO strings for DynamoDB
      const leadProfileForDB = {
        ...leadProfile,
        firstContactDate: leadProfile.firstContactDate.toISOString()
      };

      const command = new UpdateCommand({
        TableName: this.tableName,
        Key: { userId },
        UpdateExpression: 'SET leadProfile = :profile, lastActivity = :now',
        ExpressionAttributeValues: {
          ':profile': leadProfileForDB,
          ':now': new Date().toISOString()
        }
      });

      await this.client.send(command);

      logger.info('Lead profile initialized', { userId, phoneNumber });
      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error initializing lead profile', {
        error: errorMessage,
        userId
      });
      return false;
    }
  }

  /**
   * Delete conversation state (for cleanup)
   */
  async deleteConversationState(userId: string): Promise<boolean> {
    try {
      const command = new DeleteCommand({
        TableName: this.tableName,
        Key: { userId }
      });

      await this.client.send(command);

      logger.info('Conversation state deleted', { userId });
      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error deleting conversation state', {
        error: errorMessage,
        userId
      });
      return false;
    }
  }

  /**
   * Get conversation statistics
   */
  async getConversationStats(userId: string): Promise<{
    messageCount: number;
    conversationAge: number; // in hours
    lastActivity: Date | null;
  }> {
    const state = await this.getConversationState(userId);
    
    if (!state) {
      return {
        messageCount: 0,
        conversationAge: 0,
        lastActivity: null
      };
    }

    const now = new Date();
    const conversationAge = state.leadProfile?.firstContactDate 
      ? (now.getTime() - state.leadProfile.firstContactDate.getTime()) / (1000 * 60 * 60)
      : 0;

    return {
      messageCount: state.context.length,
      conversationAge,
      lastActivity: state.lastActivity
    };
  }

  /**
   * Update conversation status
   * Requirements: 1.4, 3.5
   */
  async updateConversationStatus(
    userId: string, 
    status: 'active' | 'closing' | 'closed' | 'inactive'
  ): Promise<boolean> {
    try {
      logger.info('Updating conversation status', { userId, status });

      const updateExpression: string[] = ['conversationStatus = :status', 'lastActivity = :now'];
      const expressionValues: any = {
        ':status': status,
        ':now': new Date().toISOString()
      };

      // If marking as closed, set closedAt timestamp
      if (status === 'closed' || status === 'inactive') {
        updateExpression.push('closedAt = :closedAt');
        expressionValues[':closedAt'] = new Date().toISOString();
      }

      // If marking as active, remove closedAt timestamp
      if (status === 'active') {
        updateExpression.push('closedAt = :null');
        expressionValues[':null'] = null;
      }

      const command = new UpdateCommand({
        TableName: this.tableName,
        Key: { userId },
        UpdateExpression: `SET ${updateExpression.join(', ')}`,
        ExpressionAttributeValues: expressionValues
      });

      await this.client.send(command);

      logger.info('Conversation status updated', { userId, status });
      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error updating conversation status', {
        error: errorMessage,
        userId,
        status
      });
      return false;
    }
  }

  /**
   * Check if conversation is closed or inactive
   * Requirements: 1.4, 3.5
   */
  async isConversationClosedOrInactive(userId: string): Promise<boolean> {
    try {
      const state = await this.getConversationState(userId);
      
      if (!state) {
        return false;
      }

      return state.conversationStatus === 'closed' || state.conversationStatus === 'inactive';
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error checking conversation status', {
        error: errorMessage,
        userId
      });
      return false;
    }
  }

  /**
   * Update last user message timestamp
   * Requirements: 4.1
   */
  async updateLastUserMessageAt(userId: string): Promise<boolean> {
    try {
      logger.debug('Updating last user message timestamp', { userId });

      const command = new UpdateCommand({
        TableName: this.tableName,
        Key: { userId },
        UpdateExpression: 'SET lastUserMessageAt = :timestamp, lastActivity = :now',
        ExpressionAttributeValues: {
          ':timestamp': new Date().toISOString(),
          ':now': new Date().toISOString()
        }
      });

      await this.client.send(command);

      logger.debug('Last user message timestamp updated', { userId });
      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error updating last user message timestamp', {
        error: errorMessage,
        userId
      });
      return false;
    }
  }

  /**
   * Get conversation status
   * Requirements: 1.4, 3.5
   */
  async getConversationStatus(userId: string): Promise<'active' | 'closing' | 'closed' | 'inactive' | null> {
    try {
      const state = await this.getConversationState(userId);
      return state?.conversationStatus || null;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error getting conversation status', {
        error: errorMessage,
        userId
      });
      return null;
    }
  }

  /**
   * Get all active conversations
   * Useful for monitoring and reporting
   */
  async getAllActiveConversations(): Promise<ConversationState[]> {
    try {
      const { ScanCommand } = await import('@aws-sdk/lib-dynamodb');
      
      const command = new ScanCommand({
        TableName: this.tableName,
        FilterExpression: 'conversationStatus = :status',
        ExpressionAttributeValues: {
          ':status': 'active'
        }
      });

      const result = await this.client.send(command);
      
      logger.info('Retrieved active conversations', { 
        count: result.Items?.length || 0 
      });

      return (result.Items || []) as ConversationState[];
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error getting active conversations', { error: errorMessage });
      return [];
    }
  }

  /**
   * Get conversations by status
   * Useful for filtering conversations
   */
  async getConversationsByStatus(status: 'active' | 'closing' | 'closed' | 'inactive'): Promise<ConversationState[]> {
    try {
      const { ScanCommand } = await import('@aws-sdk/lib-dynamodb');
      
      const command = new ScanCommand({
        TableName: this.tableName,
        FilterExpression: 'conversationStatus = :status',
        ExpressionAttributeValues: {
          ':status': status
        }
      });

      const result = await this.client.send(command);
      
      logger.info('Retrieved conversations by status', { 
        status,
        count: result.Items?.length || 0 
      });

      return (result.Items || []) as ConversationState[];
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error getting conversations by status', { 
        error: errorMessage,
        status 
      });
      return [];
    }
  }

  /**
   * Get lead summary for reporting
   * Returns all conversations with lead profiles
   */
  async getLeadSummary(): Promise<Array<{
    userId: string;
    name?: string;
    phoneNumber: string;
    leadStatus: string;
    firstContactDate: Date;
    interests: string[];
    topics: string[];
    conversationStatus: string;
    lastActivity: Date;
  }>> {
    try {
      const { ScanCommand } = await import('@aws-sdk/lib-dynamodb');
      
      const command = new ScanCommand({
        TableName: this.tableName,
        FilterExpression: 'attribute_exists(leadProfile)'
      });

      const result = await this.client.send(command);
      
      const leads = (result.Items || []).map((item: any) => ({
        userId: item.userId,
        name: item.leadProfile?.name,
        phoneNumber: item.leadProfile?.phoneNumber || item.userId,
        leadStatus: item.leadProfile?.leadStatus || 'unknown',
        firstContactDate: item.leadProfile?.firstContactDate 
          ? new Date(item.leadProfile.firstContactDate) 
          : new Date(),
        interests: item.leadProfile?.interests || [],
        topics: item.leadProfile?.topics || [],
        conversationStatus: item.conversationStatus || 'unknown',
        lastActivity: item.lastActivity ? new Date(item.lastActivity) : new Date()
      }));

      logger.info('Retrieved lead summary', { count: leads.length });

      return leads;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error getting lead summary', { error: errorMessage });
      return [];
    }
  }

  /**
   * Get inactive conversations (for cleanup or follow-up)
   * Returns conversations that haven't had activity in specified hours
   */
  async getInactiveConversations(inactiveHours: number = 24): Promise<ConversationState[]> {
    try {
      const { ScanCommand } = await import('@aws-sdk/lib-dynamodb');
      
      const cutoffTime = new Date();
      cutoffTime.setHours(cutoffTime.getHours() - inactiveHours);

      const command = new ScanCommand({
        TableName: this.tableName,
        FilterExpression: 'lastActivity < :cutoff AND conversationStatus = :status',
        ExpressionAttributeValues: {
          ':cutoff': cutoffTime.toISOString(),
          ':status': 'active'
        }
      });

      const result = await this.client.send(command);
      
      logger.info('Retrieved inactive conversations', { 
        inactiveHours,
        count: result.Items?.length || 0 
      });

      return (result.Items || []) as ConversationState[];
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error getting inactive conversations', { 
        error: errorMessage,
        inactiveHours 
      });
      return [];
    }
  }

  /**
   * Add business inquiry to lead profile
   * Tracks customer questions and requests about products/services
   * Migrated from lead-management service
   * 
   * @param userId - The user's phone number (conversation ID)
   * @param inquiry - The customer's question or request (max 200 chars)
   * @returns Promise<boolean> - True if inquiry was added successfully
   * 
   * Requirements: 2.2
   */
  async addBusinessInquiry(userId: string, inquiry: string): Promise<boolean> {
    try {
      const state = await this.getConversationState(userId);
      if (!state || !state.leadProfile) {
        logger.warn('No lead profile found for business inquiry', { userId });
        return false;
      }

      const newInquiry = {
        inquiry: inquiry.substring(0, 200),
        timestamp: new Date().toISOString()
      };

      const updatedInquiries = [...(state.leadProfile.businessInquiries || []), newInquiry];

      const command = new UpdateCommand({
        TableName: this.tableName,
        Key: { userId },
        UpdateExpression: 'SET leadProfile.businessInquiries = :inquiries, lastActivity = :now',
        ExpressionAttributeValues: {
          ':inquiries': updatedInquiries,
          ':now': new Date().toISOString()
        }
      });

      await this.client.send(command);

      logger.info('Business inquiry added', { userId, inquiryLength: inquiry.length });
      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error adding business inquiry', { error: errorMessage, userId });
      return false;
    }
  }

  /**
   * Track conversion opportunity
   * Records events indicating potential for customer conversion (e.g., appointment request, callback)
   * Migrated from lead-management service
   * 
   * @param userId - The user's phone number (conversation ID)
   * @param opportunity - Opportunity details including type and any additional fields
   * @returns Promise<boolean> - True if opportunity was tracked successfully
   * 
   * Requirements: 2.3
   */
  async trackConversionOpportunity(userId: string, opportunity: any): Promise<boolean> {
    try {
      const state = await this.getConversationState(userId);
      if (!state || !state.leadProfile) {
        logger.warn('No lead profile found for conversion tracking', { userId });
        return false;
      }

      const updatedOpportunities = [...(state.leadProfile.conversionOpportunities || []), {
        ...opportunity,
        timestamp: new Date().toISOString()
      }];

      const command = new UpdateCommand({
        TableName: this.tableName,
        Key: { userId },
        UpdateExpression: 'SET leadProfile.conversionOpportunities = :opportunities, lastActivity = :now',
        ExpressionAttributeValues: {
          ':opportunities': updatedOpportunities,
          ':now': new Date().toISOString()
        }
      });

      await this.client.send(command);

      logger.info('Conversion opportunity tracked', { userId, opportunityType: opportunity.type });
      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error tracking conversion opportunity', { error: errorMessage, userId });
      return false;
    }
  }

  /**
   * Update lead status
   * Changes the engagement level of a lead (new, engaged, qualified, converted)
   * Migrated from lead-management service
   * 
   * @param userId - The user's phone number (conversation ID)
   * @param status - New lead status (new, engaged, qualified, converted)
   * @param reason - Optional reason for status change (for logging)
   * @returns Promise<boolean> - True if status was updated successfully
   * 
   * Requirements: 2.4
   */
  async updateLeadStatus(userId: string, status: string, reason?: string): Promise<boolean> {
    try {
      const command = new UpdateCommand({
        TableName: this.tableName,
        Key: { userId },
        UpdateExpression: 'SET leadProfile.leadStatus = :status, lastActivity = :now',
        ExpressionAttributeValues: {
          ':status': status,
          ':now': new Date().toISOString()
        }
      });

      await this.client.send(command);

      logger.info('Lead status updated', { userId, status, reason });
      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error updating lead status', { error: errorMessage, userId, status });
      return false;
    }
  }

  /**
   * Handle lead capture - extract name from message
   * Main entry point for lead capture flow. Creates conversation state for new users,
   * extracts names from messages, and updates lead profile with captured information.
   * Migrated from lead-management service
   * 
   * @param message - WhatsApp message object containing from (phone) and text
   * @param isNewUser - Whether this is a new user (first contact)
   * @returns Promise with response message, continuation flag, and capture status
   * 
   * Requirements: 1.1, 2.1
   */
  async handleLeadCapture(message: any, isNewUser: boolean = false): Promise<{
    response: string;
    shouldContinue: boolean;
    leadCaptured: boolean;
  }> {
    try {
      logger.info('Handling lead capture', { from: message.from, isNewUser });

      const conversationState = await this.getConversationState(message.from);

      if (isNewUser || !conversationState) {
        await this.createConversationState(message.from);
        await this.initializeLeadProfile(message.from, message.from);

        return {
          response: "Hello! 👋 Welcome! I'm your AI assistant. What's your name?",
          shouldContinue: false,
          leadCaptured: false
        };
      }

      if (!conversationState.leadProfile?.name) {
        const extractedName = this.extractNameFromMessage(message.text);
        
        if (extractedName) {
          await this.updateLeadProfile(message.from, {
            name: extractedName,
            leadStatus: 'engaged'
          });

          return {
            response: `Nice to meet you, ${extractedName}! 😊 How can I help you?`,
            shouldContinue: true,
            leadCaptured: true
          };
        } else {
          return {
            response: "I'd love to help you! Could you please share your name with me?",
            shouldContinue: false,
            leadCaptured: false
          };
        }
      }

      return {
        response: "Thanks! How can I help you today?",
        shouldContinue: true,
        leadCaptured: true
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error in lead capture', { error: errorMessage, from: message.from });

      return {
        response: "Hello! I'm your AI assistant. What's your name so I can help you better?",
        shouldContinue: false,
        leadCaptured: false
      };
    }
  }

  /**
   * Extract name from user message
   * Helper method for lead capture. Attempts to identify and extract a person's name
   * from various message formats (e.g., "My name is John", "I'm Sarah", "Call me Mike")
   * 
   * @param text - The message text to parse
   * @returns The extracted and formatted name, or null if no valid name found
   * 
   * Requirements: 2.1
   */
  private extractNameFromMessage(text: string): string | null {
    const cleanText = text.trim();

    const namePatterns = [
      /^(?:my name is|i'm|i am|this is|call me)\s+([a-zA-Z\s]{2,30})$/i,
      /^hi,?\s*(?:my name is|i'm|i am)?\s*([a-zA-Z\s]{2,30})$/i,
      /^hello,?\s*(?:my name is|i'm|i am)?\s*([a-zA-Z\s]{2,30})$/i
    ];

    for (const pattern of namePatterns) {
      const match = cleanText.match(pattern);
      if (match && match[1]) {
        const name = match[1].trim();
        if (this.isValidName(name)) {
          return this.formatName(name);
        }
      }
    }

    if (cleanText.length >= 2 && cleanText.length <= 30 && /^[a-zA-Z\s]+$/.test(cleanText)) {
      const words = cleanText.split(/\s+/);
      if (words.length <= 3 && words.every(word => word.length >= 2)) {
        if (this.isValidName(cleanText)) {
          return this.formatName(cleanText);
        }
      }
    }

    return null;
  }

  /**
   * Validate if text looks like a real name
   * Checks length, character composition, and filters out common non-name words
   * 
   * @param name - The text to validate as a name
   * @returns True if the text appears to be a valid name
   * 
   * Requirements: 2.1
   */
  private isValidName(name: string): boolean {
    if (name.length < 2 || name.length > 30) return false;
    if (!/^[a-zA-Z\s]+$/.test(name)) return false;
    
    const nonNames = [
      'yes', 'no', 'ok', 'okay', 'sure', 'hello', 'hi', 'hey',
      'thanks', 'thank you', 'please', 'help', 'info', 'information'
    ];
    
    if (nonNames.includes(name.toLowerCase())) return false;
    return true;
  }

  /**
   * Format name properly (title case)
   * Converts name to title case (first letter of each word capitalized)
   * 
   * @param name - The name to format
   * @returns The formatted name in title case
   * 
   * Requirements: 2.1
   */
  private formatName(name: string): string {
    return name
      .toLowerCase()
      .split(' ')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ')
      .trim();
  }

  /**
   * Get lead by phone number (alias for getting lead profile)
   * Retrieves the lead profile data for a specific phone number
   * Migrated from lead-management service
   * 
   * @param phoneNumber - The phone number to look up
   * @returns Promise<CustomerProfile | null> - The lead profile or null if not found
   * 
   * Requirements: 1.2
   */
  async getLeadByPhoneNumber(phoneNumber: string): Promise<any | null> {
    const state = await this.getConversationState(phoneNumber);
    return state?.leadProfile || null;
  }

  /**
   * Get lead statistics
   * Provides aggregate statistics across all leads (total, new, qualified, converted)
   * Migrated from lead-management service
   * 
   * @returns Promise with lead counts by status
   * 
   * Requirements: 1.1
   */
  async getLeadStats(): Promise<{
    totalLeads: number;
    newLeads: number;
    qualifiedLeads: number;
    convertedLeads: number;
  }> {
    try {
      const { ScanCommand } = await import('@aws-sdk/lib-dynamodb');
      
      const command = new ScanCommand({
        TableName: this.tableName,
        FilterExpression: 'attribute_exists(leadProfile)',
        ProjectionExpression: 'leadProfile.leadStatus'
      });

      const result = await this.client.send(command);
      const leads = result.Items || [];

      const stats = {
        totalLeads: leads.length,
        newLeads: leads.filter((item: any) => item.leadProfile?.leadStatus === 'new').length,
        qualifiedLeads: leads.filter((item: any) => item.leadProfile?.leadStatus === 'qualified').length,
        convertedLeads: leads.filter((item: any) => item.leadProfile?.leadStatus === 'converted').length
      };

      logger.debug('Lead statistics calculated', stats);
      return stats;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error getting lead statistics', { error: errorMessage });
      
      return {
        totalLeads: 0,
        newLeads: 0,
        qualifiedLeads: 0,
        convertedLeads: 0
      };
    }
  }
}

// Export singleton instance
export const conversationStateService = new ConversationStateService();
