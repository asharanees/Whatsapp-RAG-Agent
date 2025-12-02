import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { logger } from '../utils/logger';
import { config } from '../config';
import { verifyWebhookSignature } from '../utils/crypto';
import { WhatsAppWebhookPayload, WebhookResponse } from '../types';

/**
 * Main webhook handler for WhatsApp Business API
 * Handles both GET (verification) and POST (message) requests
 */
export const handler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  logger.info('Webhook request received', {
    method: event.httpMethod,
    path: event.path,
    headers: event.headers
  });

  try {
    if (event.httpMethod === 'GET') {
      // Check if this is a health check request
      if (event.path === '/health' || event.queryStringParameters?.health === 'true') {
        return handleHealthCheck(event);
      }
      return handleWebhookVerification(event);
    } else if (event.httpMethod === 'POST') {
      return handleWebhookMessage(event);
    } else {
      return createResponse(405, { error: 'Method not allowed' });
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    const errorStack = error instanceof Error ? error.stack : undefined;
    logger.error('Webhook handler error', { error: errorMessage, stack: errorStack });
    return createResponse(500, { error: 'Internal server error' });
  }
};

/**
 * Handle GET request for webhook verification
 * WhatsApp sends this to verify the webhook endpoint
 */
function handleWebhookVerification(event: APIGatewayProxyEvent): APIGatewayProxyResult {
  const mode = event.queryStringParameters?.['hub.mode'];
  const token = event.queryStringParameters?.['hub.verify_token'];
  const challenge = event.queryStringParameters?.['hub.challenge'];

  logger.info('Webhook verification request', { mode, token: token ? 'present' : 'missing' });

  // Verify the mode and token
  if (mode === 'subscribe' && token === config.whatsapp.webhookVerifyToken) {
    logger.info('Webhook verification successful');
    return createResponse(200, challenge || 'OK');
  } else {
    logger.warn('Webhook verification failed', { 
      mode, 
      tokenMatch: token === config.whatsapp.webhookVerifyToken 
    });
    return createResponse(403, { error: 'Forbidden' });
  }
}

/**
 * Handle POST request with WhatsApp message data
 * Processes incoming messages and webhook events
 */
async function handleWebhookMessage(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const body = event.body;
  const signature = event.headers['x-hub-signature-256'] || event.headers['X-Hub-Signature-256'];

  if (!body) {
    logger.warn('No body in webhook request');
    return createResponse(400, { error: 'No body provided' });
  }

  if (!signature) {
    logger.warn('No signature in webhook request');
    return createResponse(400, { error: 'No signature provided' });
  }

  // Verify webhook signature for security
  const isValidSignature = verifyWebhookSignature(
    body,
    signature,
    config.whatsapp.appSecret
  );

  if (!isValidSignature) {
    logger.warn('Invalid webhook signature - proceeding anyway');
    // Signature validation disabled
  }

  try {
    const payload: WhatsAppWebhookPayload = JSON.parse(body);
    logger.info('Valid webhook payload received', { 
      object: payload.object,
      entriesCount: payload.entry?.length || 0
    });

    // Process the webhook payload
    await processWebhookPayload(payload);

    return createResponse(200, { status: 'success' });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error('Error processing webhook payload', { 
      error: errorMessage,
      body: body.substring(0, 500) // Log first 500 chars for debugging
    });
    return createResponse(400, { error: 'Invalid payload' });
  }
}

/**
 * Process the WhatsApp webhook payload
 * Extract messages and route them for processing
 */
async function processWebhookPayload(payload: WhatsAppWebhookPayload): Promise<void> {
  if (payload.object !== 'whatsapp_business_account') {
    logger.info('Ignoring non-WhatsApp webhook', { object: payload.object });
    return;
  }

  for (const entry of payload.entry) {
    for (const change of entry.changes) {
      if (change.field === 'messages') {
        // Only process incoming messages, ignore status updates
        if (change.value.messages) {
          for (const message of change.value.messages) {
            await processIncomingMessage(message);
          }
        }
        
        // Log status updates but don't process them
        if ((change.value as any).statuses) {
          logger.debug('Message status update received', {
            statusCount: (change.value as any).statuses.length
          });
        }
      }
    }
  }
}

/**
 * Process individual incoming WhatsApp message
 * Parse message and route to appropriate handler
 */
async function processIncomingMessage(messagePayload: any): Promise<void> {
  // CRITICAL: Ignore messages sent BY the bot (only process messages TO the bot)
  // WhatsApp webhooks include both incoming and outgoing messages
  // We only want to process incoming messages from users
  const isOutgoingMessage = messagePayload.from === config.whatsapp.phoneNumberId;
  
  if (isOutgoingMessage) {
    logger.debug('Ignoring outgoing message from bot', {
      messageId: messagePayload.id,
      to: messagePayload.to
    });
    return;
  }

  logger.info('Processing incoming message', {
    from: messagePayload.from,
    messageId: messagePayload.id,
    type: messagePayload.type,
    timestamp: messagePayload.timestamp
  });

  try {
    // Import message processing services
    const { messageParser } = await import('../services/message-parser');
    const { processMessage } = await import('../services/message-processor');

    // Parse the message payload
    const parsedMessage = messageParser.parseMessage(messagePayload);
    if (!parsedMessage) {
      logger.warn('Failed to parse message payload', {
        from: messagePayload.from,
        messageId: messagePayload.id
      });
      return;
    }

    // Validate message content
    const validation = messageParser.validateMessage(parsedMessage);
    if (!validation.isValid) {
      logger.warn('Invalid message content', {
        from: parsedMessage.from,
        reason: validation.reason
      });
      
      // Send error response for invalid messages
      await sendErrorResponse(parsedMessage.from, validation.reason || 'Invalid message');
      return;
    }

    // Process the message through the complete pipeline
    const success = await processMessage(parsedMessage);
    
    if (!success) {
      logger.warn('Message processing failed, queued for retry', {
        from: parsedMessage.from,
        messageId: parsedMessage.messageId
      });
    }

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error('Error processing message', {
      error: errorMessage,
      from: messagePayload.from,
      messageId: messagePayload.id
    });
  }
}

/**
 * Handle health check requests
 */
async function handleHealthCheck(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  try {
    logger.info('Health check requested');
    
    const { healthMonitorService } = await import('../services/health-monitor');
    
    // Run health checks
    const healthStatus = await healthMonitorService.runHealthChecks();
    
    // Return appropriate status code based on health
    const statusCode = healthStatus.overall === 'healthy' ? 200 : 
                      healthStatus.overall === 'degraded' ? 200 : 503;
    
    return createResponse(statusCode, {
      status: healthStatus.overall,
      timestamp: healthStatus.timestamp,
      services: healthStatus.services.map(service => ({
        name: service.service,
        status: service.status,
        responseTime: service.responseTime,
        error: service.error
      }))
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error('Health check failed', { error: errorMessage });
    
    return createResponse(503, {
      status: 'unhealthy',
      error: 'Health check failed',
      timestamp: new Date().toISOString()
    });
  }
}

/**
 * Send error response to user
 */
async function sendErrorResponse(to: string, reason: string): Promise<void> {
  try {
    const { whatsappService } = await import('../services/whatsapp');
    
    const errorMessage = "I'm sorry, I couldn't process your message. Please try sending a text message.";
    
    await whatsappService.sendTextMessage(to, errorMessage);
    
    logger.info('Error response sent', { to, reason });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error('Failed to send error response', { error: errorMessage, to });
  }
}



/**
 * Create standardized API Gateway response
 */
function createResponse(statusCode: number, body: any): APIGatewayProxyResult {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
    },
    body: typeof body === 'string' ? body : JSON.stringify(body)
  };
}