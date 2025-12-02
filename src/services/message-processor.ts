import { logger } from '../utils/logger';
import { WhatsAppMessage, ConversationState, RAGResponse } from '../types';
import { messageParser } from './message-parser';
import { messageRouter, MessageRoute } from './message-router';
import { conversationStateService } from './conversation-state';
// import { leadManagementService } from './lead-management'; // Removed - using conversation-state instead
import { messageQueueService } from './message-queue';
import { whatsappService } from './whatsapp';
import { isClosingSignal, generateClosingMessage, isInactive } from './conversation-closing';

/**
 * Main Message Processor
 * Orchestrates the entire message processing pipeline
 */
export class MessageProcessor {
  /**
   * Process incoming WhatsApp message through the complete pipeline
   */
  static async processMessage(message: WhatsAppMessage): Promise<boolean> {
    try {
      logger.info('Starting message processing pipeline', {
        from: message.from,
        messageId: message.messageId,
        type: message.type
      });

      // Step 1: Load or create conversation state
      let conversationState = await conversationStateService.getConversationState(message.from);
      const isNewUser = !conversationState;

      if (isNewUser) {
        conversationState = await conversationStateService.createConversationState(message.from);
        logger.info('New user detected', { from: message.from });
      } else {
        logger.info('Existing user detected', { 
          from: message.from,
          hasLeadProfile: !!conversationState?.leadProfile,
          hasName: !!conversationState?.leadProfile?.name,
          userName: conversationState?.leadProfile?.name || 'NOT_SET',
          contextLength: conversationState?.context?.length || 0,
          lastActivity: conversationState?.lastActivity,
          conversationStatus: conversationState?.conversationStatus
        });
      }

      // Step 1.5: Check for inactivity (Requirement 4.1, 4.3)
      if (conversationState && isInactive(conversationState.lastUserMessageAt)) {
        const hoursSinceLastMessage = conversationState.lastUserMessageAt 
          ? (new Date().getTime() - new Date(conversationState.lastUserMessageAt).getTime()) / (1000 * 60 * 60)
          : 0;
        
        logger.info('CLOSING EVENT: Conversation marked as inactive', {
          from: message.from,
          lastUserMessageAt: conversationState.lastUserMessageAt,
          hoursSinceLastMessage: hoursSinceLastMessage.toFixed(2),
          previousStatus: conversationState.conversationStatus,
          event: 'conversation_inactive'
        });
        
        // Mark as inactive (silent, no message sent)
        conversationState.conversationStatus = 'inactive';
        await conversationStateService.updateConversationState(conversationState);
      }

      // Step 1.6: Check if conversation is closed or inactive and reopen if needed (Requirements 3.2, 3.3, 3.5, 4.4)
      if (conversationState && (conversationState.conversationStatus === 'closed' || conversationState.conversationStatus === 'inactive')) {
        const previousStatus = conversationState.conversationStatus;
        const timeSinceClosed = conversationState.closedAt 
          ? (new Date().getTime() - new Date(conversationState.closedAt).getTime()) / (1000 * 60)
          : null;
        
        logger.info('CLOSING EVENT: Reopening closed/inactive conversation', {
          from: message.from,
          previousStatus: previousStatus,
          lastUserMessageAt: conversationState.lastUserMessageAt,
          closedAt: conversationState.closedAt,
          minutesSinceClosed: timeSinceClosed ? timeSinceClosed.toFixed(2) : 'N/A',
          customerName: conversationState.leadProfile?.name || 'unknown',
          event: 'conversation_reopened'
        });
        
        // Reopen conversation (Requirement 3.2)
        conversationState.conversationStatus = 'active';
        conversationState.lastUserMessageAt = new Date();
        await conversationStateService.updateConversationState(conversationState);
        
        // Send appropriate greeting (Requirement 3.3)
        const customerName = conversationState.leadProfile?.name;
        const greetingMessage = customerName 
          ? `Welcome back, ${customerName}! 👋 How can I help you today?`
          : `Welcome back! 👋 How can I help you today?`;
        
        const greetingResult = await whatsappService.sendTextMessage(message.from, greetingMessage);
        
        if (greetingResult.success) {
          await conversationStateService.addMessageToContext(message.from, greetingMessage, false);
          
          logger.info('CLOSING EVENT: Conversation reopened successfully', {
            from: message.from,
            previousStatus: previousStatus,
            greetingSent: true,
            greetingMessage: greetingMessage,
            event: 'conversation_reopened_success'
          });
        } else {
          logger.error('CLOSING EVENT: Failed to send reopening greeting', {
            from: message.from,
            previousStatus: previousStatus,
            error: greetingResult.error,
            event: 'conversation_reopened_error'
          });
        }
      }

      // Step 2: Check if this message was already processed (prevent duplicates by messageId)
      const recentMessages = conversationState?.context.slice(-10) || [];
      const messageAlreadyProcessed = recentMessages.some(msg => 
        msg.messageId === message.messageId
      );
      
      if (messageAlreadyProcessed) {
        logger.warn('Duplicate message detected by messageId - SKIPPING processing', {
          from: message.from,
          messageId: message.messageId,
          messagePreview: message.text.substring(0, 50)
        });
        return true; // Return success but skip processing
      }
      
      // Also check for duplicate text in recent messages (secondary check)
      const recentUserMessages = conversationState?.context
        .filter(msg => msg.isUser)
        .slice(-3)
        .map(msg => msg.message) || [];
      
      if (recentUserMessages.includes(message.text)) {
        logger.warn('Duplicate message text detected - SKIPPING processing', {
          from: message.from,
          messageId: message.messageId,
          messagePreview: message.text.substring(0, 50)
        });
        return true; // Return success but skip processing
      }

      // Add message to conversation context with actual WhatsApp messageId for duplicate detection
      await conversationStateService.addMessageToContext(message.from, message.text, true, message.messageId);

      // Step 1.7: Check for closing signal (Requirements 1.1, 1.2, 1.3, 1.4, 1.5)
      if (conversationState && isClosingSignal(message.text)) {
        const { getClosingType } = await import('./conversation-closing');
        const closingType = getClosingType(message.text);
        
        logger.info('CLOSING EVENT: Closing signal detected', {
          from: message.from,
          message: message.text,
          closingType: closingType,
          customerName: conversationState.leadProfile?.name || 'unknown',
          conversationAge: conversationState.context.length,
          event: 'closing_signal_detected'
        });

        // Generate closing message based on context
        const customerName = conversationState.leadProfile?.name;
        const hadCallback = conversationState.leadProfile?.callBackRequests?.some(
          req => req.status === 'pending' || req.status === 'scheduled'
        ) || false;
        const hadAppointment = (conversationState.leadProfile?.appointmentLinksShared || 0) > 0;

        const closingMessage = generateClosingMessage(customerName, hadCallback, hadAppointment);

        logger.info('CLOSING EVENT: Sending closing message', {
          from: message.from,
          closingMessage,
          closingMessageLength: closingMessage.length,
          hadCallback,
          hadAppointment,
          customerName: customerName || 'unknown',
          event: 'closing_message_sent'
        });

        // Send closing message
        const messageResult = await whatsappService.sendTextMessage(message.from, closingMessage);

        if (messageResult.success) {
          // Add closing message to context
          await conversationStateService.addMessageToContext(message.from, closingMessage, false);

          // Mark conversation as closed
          conversationState.conversationStatus = 'closed';
          conversationState.closedAt = new Date();
          await conversationStateService.updateConversationState(conversationState);

          logger.info('CLOSING EVENT: Conversation marked as closed', {
            from: message.from,
            closedAt: conversationState.closedAt,
            closingType: closingType,
            totalMessages: conversationState.context.length,
            hadCallback,
            hadAppointment,
            customerName: customerName || 'unknown',
            event: 'conversation_closed_success'
          });

          return true;
        } else {
          logger.error('CLOSING EVENT: Failed to send closing message', {
            from: message.from,
            error: messageResult.error,
            closingMessage,
            event: 'closing_message_error'
          });

          // Still mark as closed even if message failed
          conversationState.conversationStatus = 'closed';
          conversationState.closedAt = new Date();
          await conversationStateService.updateConversationState(conversationState);

          logger.warn('CLOSING EVENT: Conversation marked as closed despite message failure', {
            from: message.from,
            closedAt: conversationState.closedAt,
            event: 'conversation_closed_with_error'
          });

          return false;
        }
      }

      // Reload conversation state to get updated context
      conversationState = await conversationStateService.getConversationState(message.from);

      // Step 4: Route message to appropriate handler FIRST (callback/booking have priority)
      const routingDecision = messageRouter.routeMessage(message, conversationState || undefined);
      
      // Step 4: Check for quick response ONLY if not callback/booking/conversion
      // Quick responses should NOT interfere with callback or booking flows
      if (routingDecision.route === 'rag_agent') {
        const { quickResponseService } = await import('./quick-response');
        const quickResponse = quickResponseService.checkForQuickResponse(
          message,
          conversationState?.leadProfile?.name
        );

        if (quickResponse.matched && quickResponse.response) {
          logger.info('Quick response matched - skipping RAG', {
            from: message.from,
            responseType: quickResponse.responseType,
            confidence: quickResponse.confidence
          });

          // Send quick response immediately
          const messageResult = await whatsappService.sendTextMessage(message.from, quickResponse.response);
          
          if (messageResult.success) {
            // Add to context
            await conversationStateService.addMessageToContext(message.from, quickResponse.response, false);
            
            // Update conversation state
            if (conversationState) {
              conversationState.lastUserMessageAt = new Date();
              await conversationStateService.updateConversationState(conversationState);
            }

            logger.info('Quick response sent successfully', {
              from: message.from,
              responseType: quickResponse.responseType
            });

            // Send conversion buttons after quick response (same as RAG responses)
            const customerName = conversationState?.leadProfile?.name;
            
            logger.info('Sending conversion buttons after quick response', {
              from: message.from,
              hasName: !!customerName,
              responseType: quickResponse.responseType
            });
            
            // Send conversion buttons as a separate message
            const buttonResult = await whatsappService.sendButtonMessage(
              message.from,
              customerName ? `${customerName}, how would you like to proceed?` : 'How would you like to proceed?',
              [
                { id: 'book_consultation', title: '📅 Book Consultation' },
                { id: 'request_callback', title: '📞 Request Callback' }
              ]
            );
            
            if (!buttonResult.success) {
              logger.warn('Button message failed after quick response, sending text fallback', {
                from: message.from,
                error: buttonResult.error
              });
              // Fallback: send text options
              const textOptions = customerName 
                ? `${customerName}, would you like to:\n📅 Book a consultation\n📞 Request a call back`
                : 'Would you like to:\n📅 Book a consultation\n📞 Request a call back';
              await whatsappService.sendTextMessage(message.from, textOptions);
            }

            return true;
          }
        }
      }
      
      logger.info('Message routed', {
        from: message.from,
        route: routingDecision.route,
        reason: routingDecision.reason,
        priority: routingDecision.priority,
        hasConversationState: !!conversationState,
        hasLeadProfile: !!conversationState?.leadProfile,
        hasName: !!conversationState?.leadProfile?.name,
        userName: conversationState?.leadProfile?.name || 'NOT_SET'
      });

      // Step 5: Process based on route
      let response: string;
      let shouldContinue = true;

      switch (routingDecision.route) {
        case 'greeting':
          response = await MessageProcessor.handleGreeting(message, isNewUser);
          break;

        case 'lead_capture':
          const leadResult = await conversationStateService.handleLeadCapture(message, isNewUser);
          response = leadResult.response;
          shouldContinue = leadResult.shouldContinue;
          
          // If lead was captured successfully, reload conversation state and re-route
          if (leadResult.leadCaptured) {
            logger.info('Lead captured successfully, reloading conversation state', {
              from: message.from
            });
            
            // Reload conversation state with the updated name
            conversationState = await conversationStateService.getConversationState(message.from);
            
            // If we should continue and have a name, re-route the message
            if (leadResult.shouldContinue && conversationState?.leadProfile?.name) {
              // Re-route the message with updated state
              const newRoutingDecision = messageRouter.routeMessage(message, conversationState);
              
              logger.info('Re-routing message after lead capture', {
                from: message.from,
                newRoute: newRoutingDecision.route,
                userName: conversationState.leadProfile.name
              });
              
              // Process based on new route (likely rag_agent)
              if (newRoutingDecision.route === 'rag_agent') {
                const ragResponse = await MessageProcessor.handleRAGQuery(message, conversationState);
                response = `${response}\n\n${ragResponse}`;
              } else if (newRoutingDecision.route === 'conversion') {
                const conversionResponse = await MessageProcessor.handleConversion(message, newRoutingDecision.metadata);
                response = `${response}\n\n${conversionResponse}`;
              }
              // For other routes, keep the original lead capture response
            }
          }
          break;

        case 'conversion':
          response = await MessageProcessor.handleConversion(message, routingDecision.metadata);
          break;

        case 'rag_agent':
          response = await MessageProcessor.handleRAGQuery(message, conversationState!);
          break;

        case 'unsupported':
          response = await MessageProcessor.handleUnsupportedMessage(message, routingDecision.metadata);
          break;

        default:
          response = "I'm here to help! Could you please rephrase your message?";
      }

      // Step 6: Send response
      if (routingDecision.requiresResponse && response) {
        // Check if we've already sent this exact response recently (prevent loops)
        const recentContext = conversationState?.context.slice(-6) || []; // Last 6 messages
        const recentBotMessages = recentContext.filter(msg => !msg.isUser).map(msg => msg.message);
        
        // If the exact same response was sent in the last 3 bot messages, skip it
        if (recentBotMessages.slice(-3).some(msg => msg === response)) {
          logger.warn('Duplicate response detected, skipping send', {
            from: message.from,
            responsePreview: response.substring(0, 100)
          });
          return true; // Return success but don't send duplicate
        }
        
        // Also check for similar responses (first 200 chars match)
        const responseStart = response.substring(0, 200);
        if (recentBotMessages.slice(-3).some(msg => msg.substring(0, 200) === responseStart)) {
          logger.warn('Similar response detected, skipping send', {
            from: message.from,
            responsePreview: response.substring(0, 100)
          });
          return true; // Return success but don't send similar response
        }

        const messageResult = await whatsappService.sendTextMessage(message.from, response);
        
        if (!messageResult.success) {
          logger.error('Failed to send response', {
            from: message.from,
            error: messageResult.error
          });
          return false;
        }

        // Add bot response to context
        await conversationStateService.addMessageToContext(message.from, response, false);
        
        // If this was a RAG response, ALWAYS offer conversion options after the response
        if (routingDecision.route === 'rag_agent') {
          const customerName = conversationState?.leadProfile?.name;
          
          logger.info('Sending conversion buttons after RAG response', {
            from: message.from,
            hasName: !!customerName
          });
          
          // Send conversion buttons as a separate message
          const buttonResult = await whatsappService.sendButtonMessage(
            message.from,
            customerName ? `${customerName}, how would you like to proceed?` : 'How would you like to proceed?',
            [
              { id: 'book_consultation', title: '📅 Book Consultation' },
              { id: 'request_callback', title: '📞 Request Callback' }
            ]
          );
          
          if (!buttonResult.success) {
            logger.warn('Button message failed, sending text fallback', {
              from: message.from,
              error: buttonResult.error
            });
            // Fallback: send text options
            const textOptions = customerName 
              ? `${customerName}, would you like to:\n📅 Book a consultation\n📞 Request a call back`
              : 'Would you like to:\n📅 Book a consultation\n📞 Request a call back';
            await whatsappService.sendTextMessage(message.from, textOptions);
          }
        }
      }

      // Step 7: Update conversation state
      if (conversationState) {
        // Update lastUserMessageAt timestamp
        conversationState.lastUserMessageAt = new Date();
        await conversationStateService.updateConversationState(conversationState);
      }

      logger.info('Message processing completed successfully', {
        from: message.from,
        route: routingDecision.route,
        responseLength: response?.length || 0
      });

      return true;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error in message processing pipeline', {
        error: errorMessage,
        from: message.from,
        messageId: message.messageId
      });

      // Queue message for retry
      await messageQueueService.queueMessageForRetry(message, errorMessage, 'medium');
      
      return false;
    }
  }

  /**
   * Handle greeting messages
   */
  private static async handleGreeting(message: WhatsAppMessage, isNewUser: boolean): Promise<string> {
    // Get conversation state to check for customer name
    const conversationState = await conversationStateService.getConversationState(message.from);
    const customerName = conversationState?.leadProfile?.name;
    
    if (isNewUser) {
      return "Hello! 👋 I'm your AI assistant. What's your name?";
    } else {
      const namePrefix = customerName ? `${customerName}! ` : '';
      return `Hello ${namePrefix}What can I assist you with?`;
    }
  }

  /**
   * Handle conversion requests (appointments, callbacks)
   */
  private static async handleConversion(message: WhatsAppMessage, metadata: any): Promise<string> {
    const conversionType = metadata?.conversionType || 'both';
    
    logger.info('Handling conversion request', {
      from: message.from,
      conversionType,
      urgency: metadata?.urgency
    });

    // Get conversation state for context
    const conversationState = await conversationStateService.getConversationState(message.from);
    if (!conversationState) {
      return "I'd be happy to help you with that! Please let me know how I can assist you.";
    }

    // Check if user is specifying a preference for booking vs callback
    const messageText = message.text.toLowerCase();
    const wantsBooking = messageText.includes('book') || messageText.includes('schedule') || messageText.includes('appointment') || messageText.includes('consultation');
    const wantsCallback = messageText.includes('call') || messageText.includes('phone') || messageText.includes('speak');

    if (wantsBooking && !wantsCallback) {
      return MessageProcessor.handleAppointmentRequest(message, conversationState);
    } else if (wantsCallback && !wantsBooking) {
      return MessageProcessor.handleCallbackRequest(message, conversationState, metadata?.urgency);
    } else if (conversionType === 'appointment') {
      return MessageProcessor.handleAppointmentRequest(message, conversationState);
    } else if (conversionType === 'callback') {
      return MessageProcessor.handleCallbackRequest(message, conversationState, metadata?.urgency);
    } else {
      // Offer both options
      return MessageProcessor.handleBothOptions(message, conversationState, metadata);
    }
  }

  /**
   * Handle appointment booking requests
   */
  private static async handleAppointmentRequest(
    message: WhatsAppMessage, 
    conversationState: ConversationState
  ): Promise<string> {
    try {
      // Import appointment handler
      const { appointmentHandler } = await import('./appointment-handler');
      
      // Process the appointment request
      const appointmentResponse = await appointmentHandler.handleAppointmentRequest(
        message,
        conversationState
      );

      if (appointmentResponse.success && appointmentResponse.bookingLink) {
        // Return booking link with short message
        const customerName = conversationState.leadProfile?.name;
        const namePrefix = customerName ? `${customerName}, ` : '';
        return `${namePrefix}Perfect! Here's your booking link:\n\n🔗 ${appointmentResponse.bookingLink}`;
      } else {
        // Return fallback message
        return appointmentResponse.instructions;
      }

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error in appointment request handling', {
        error: errorMessage,
        from: message.from
      });

      // Fallback response
      const fallbackName = conversationState.leadProfile?.name;
      const namePrefix = fallbackName ? `${fallbackName}, ` : '';
      
      return `${namePrefix}I'd be happy to help you book an appointment! Let me connect you with someone who can provide you with our booking information. Would you like someone to call you back?`;
    }
  }

  /**
   * Handle both options (booking + callback)
   */
  private static async handleBothOptions(
    message: WhatsAppMessage,
    conversationState: ConversationState,
    metadata: any
  ): Promise<string> {
    try {
      const customerName = conversationState.leadProfile?.name;
      const namePrefix = customerName ? `${customerName}, ` : '';

      // Try to get booking link from knowledge base
      const { appointmentHandler } = await import('./appointment-handler');
      const mockAppointmentMessage = {
        ...message,
        text: 'I want to book a consultation'
      };

      const appointmentResponse = await appointmentHandler.handleAppointmentRequest(
        mockAppointmentMessage,
        conversationState
      );

      // Simple response with both options
      let finalResponse = `${namePrefix}I can help you with that!\n\n`;

      // If we have a booking link, add it
      if (appointmentResponse.success && appointmentResponse.bookingLink) {
        finalResponse += `📅 Book online: ${appointmentResponse.bookingLink}\n\n`;
      }
      
      finalResponse += `📞 Or let me know when you'd like a call back (e.g., "tomorrow morning" or "any time")`;

      return finalResponse;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error in both options handling', {
        error: errorMessage,
        from: message.from
      });

      const customerName = conversationState.leadProfile?.name;
      const namePrefix = customerName ? `${customerName}, ` : '';
      return `${namePrefix}I'd be happy to help! Would you like to book a consultation or request a call back?`;
    }
  }

  /**
   * Handle callback requests
   */
  private static async handleCallbackRequest(
    message: WhatsAppMessage, 
    conversationState: ConversationState,
    urgency?: string
  ): Promise<string> {
    try {
      // Import callback handler
      const { callBackHandler } = await import('./callback-handler');
      const { notificationService } = await import('./notification-service');

      // Analyze the message for callback request details
      const analysis = callBackHandler.analyzeCallBackRequest(message, conversationState);
      
      // If urgency was provided from conversion analysis, use it
      if (urgency) {
        analysis.urgency = urgency as 'low' | 'medium' | 'high';
      }

      // Handle the callback request
      const result = await callBackHandler.handleCallBackRequest(message, conversationState, analysis);

      // If callback was created successfully, send notification IMMEDIATELY
      if (result.callBackCreated && result.callBackId) {
        // Get the created callback request from conversation state
        const updatedState = await conversationStateService.getConversationState(message.from);
        const callBackRequest = updatedState?.leadProfile?.callBackRequests.find(
          req => req.id === result.callBackId
        );

        if (callBackRequest) {
          // Send SNS notification to agent IMMEDIATELY
          await notificationService.sendCallBackNotification(callBackRequest, conversationState);
          
          logger.info('Callback notification sent IMMEDIATELY', {
            callBackId: result.callBackId,
            from: message.from,
            urgency: callBackRequest.urgency,
            preferredTime: callBackRequest.preferredTime
          });
        }
      } else if (result.needsTimeInfo) {
        // User needs to provide time information - this is handled in the response
        logger.info('Callback request pending time information', {
          from: message.from
        });
      }

      return result.response;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error in callback request handling', {
        error: errorMessage,
        from: message.from
      });

      // Fallback response
      return `Great! Our agent will call you soon. 📞`;
    }
  }

  /**
   * Handle RAG agent queries
   */
  private static async handleRAGQuery(message: WhatsAppMessage, conversationState: ConversationState): Promise<string> {
    // CRITICAL: Check conversation state before expensive RAG query
    if (conversationState.conversationStatus === 'closed' || conversationState.conversationStatus === 'inactive') {
      logger.warn('Prevented RAG query on closed/inactive conversation', {
        from: message.from,
        conversationStatus: conversationState.conversationStatus,
        closedAt: conversationState.closedAt,
        messagePreview: message.text.substring(0, 50)
      });
      
      // Return empty string - the conversation should have been reopened earlier in the flow
      // If we reach here, something is wrong with the flow
      return '';
    }

    logger.info('Processing RAG query', {
      from: message.from,
      queryLength: message.text.length,
      contextLength: conversationState.context.length,
      conversationStatus: conversationState.conversationStatus
    });

    try {
      // Import RAG service
      const { bedrockRAGService } = await import('./bedrock-rag');

      // Get customer name from lead profile
      const customerName = conversationState.leadProfile?.name;

      // Query the knowledge base with context
      const ragResponse = await bedrockRAGService.queryKnowledgeBase(
        message.text,
        conversationState,
        customerName
      );

      logger.info('RAG response received', {
        from: message.from,
        confidence: ragResponse.confidence,
        sourcesCount: ragResponse.sources.length,
        suggestHandover: ragResponse.suggestHumanHandover,
        responseLength: ragResponse.answer.length
      });

      // Add business inquiry to lead profile
      await conversationStateService.addBusinessInquiry(message.from, message.text);

      // Track the RAG interaction
      await MessageProcessor.trackRAGInteraction(message.from, message.text, ragResponse);

      // Analyze conversion opportunity using advanced detection
      const { conversionDetector } = await import('./conversion-detector');
      const { responseTemplates } = await import('./response-templates');
      
      const conversionAnalysis = conversionDetector.analyzeConversionOpportunity(
        message,
        conversationState,
        ragResponse
      );

      // Build response - DON'T send here, let main flow handle it to prevent duplicates
      let finalResponse = ragResponse.answer;
      
      // Note: We return the response and let the main flow send it
      // This prevents duplicate messages

      // Track conversion opportunity if analysis suggests it
      if (conversionAnalysis.shouldOffer || ragResponse.suggestHumanHandover) {
        const conversionOpportunity = conversionDetector.createConversionOpportunity(
          conversionAnalysis,
          message
        );
        await conversationStateService.trackConversionOpportunity(message.from, conversionOpportunity);
      }

      // Update lead status based on engagement and conversion analysis
      if (conversionAnalysis.shouldOffer && conversionAnalysis.confidence > 0.7) {
        await conversationStateService.updateLeadStatus(message.from, 'qualified', 'High conversion opportunity detected');
      } else if (ragResponse.confidence > 0.7) {
        await conversationStateService.updateLeadStatus(message.from, 'engaged', 'High-quality RAG interaction');
      } else if (ragResponse.suggestHumanHandover || conversionAnalysis.urgency === 'high') {
        await conversationStateService.updateLeadStatus(message.from, 'qualified', 'Needs human assistance');
      }

      return finalResponse;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error in RAG query processing', {
        error: errorMessage,
        from: message.from,
        query: message.text.substring(0, 100)
      });

      // Fallback to business inquiry handling
      await conversationStateService.addBusinessInquiry(message.from, message.text);
      
      return await MessageProcessor.getFallbackBusinessResponse(message, conversationState);
    }
  }

  /**
   * Track RAG interaction for analytics
   */
  private static async trackRAGInteraction(
    userId: string, 
    query: string, 
    ragResponse: RAGResponse
  ): Promise<void> {
    try {
      // Track conversion opportunity if confidence is low or handover suggested
      if (ragResponse.confidence < 0.6 || ragResponse.suggestHumanHandover) {
        await conversationStateService.trackConversionOpportunity(userId, {
          type: 'callback',
          confidence: ragResponse.confidence,
          reason: ragResponse.suggestHumanHandover ? 'RAG suggested handover' : 'Low confidence response',
          suggestedMessage: 'Would you like someone to call you back to discuss this in detail?'
        });
      }

      logger.debug('RAG interaction tracked', {
        userId,
        queryLength: query.length,
        confidence: ragResponse.confidence,
        sourcesCount: ragResponse.sources.length
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Error tracking RAG interaction', {
        error: errorMessage,
        userId
      });
    }
  }



  /**
   * Get fallback business response when RAG fails
   */
  private static async getFallbackBusinessResponse(message: WhatsAppMessage, conversationState: ConversationState): Promise<string> {
    const { responseTemplates } = await import('./response-templates');
    
    const customerName = conversationState.leadProfile?.name;
    const fallbackTemplate = responseTemplates.generateFallbackResponse(customerName, true);
    
    return fallbackTemplate.message;
  }

  /**
   * Handle unsupported message types
   */
  private static async handleUnsupportedMessage(message: WhatsAppMessage, metadata: any): Promise<string> {
    const messageType = metadata?.messageType || 'unknown';
    
    logger.info('Handling unsupported message', {
      from: message.from,
      messageType
    });

    const { responseTemplates } = await import('./response-templates');
    const unsupportedTemplate = responseTemplates.generateUnsupportedMessageResponse(messageType);
    
    return unsupportedTemplate.message;
  }
}

/**
 * Export the main processing function
 */
export const processMessage = MessageProcessor.processMessage;

// Set up the message processor callback to avoid circular dependency
messageQueueService.setMessageProcessor(MessageProcessor.processMessage);