# Implementation Plan

- [x] 1. Set up project structure and core interfaces



  - Create directory structure for webhook, processing, integration, and response components
  - Define TypeScript interfaces for WhatsApp messages, RAG responses, and system configuration
  - Set up package.json with required dependencies (express, axios, crypto, etc.)
  - _Requirements: 8.1, 8.5_

- [x] 2. Implement webhook handler and authentication







  - [x] 2.1 Create webhook endpoint for WhatsApp events

    - Implement Express.js server with webhook route
    - Handle GET requests for webhook verification
    - Handle POST requests for incoming messages


    - _Requirements: 1.1, 2.2_
  
  - [x] 2.2 Implement webhook signature verification

    - Create HMAC-SHA256 signature validation


    - Verify incoming webhook requests against Meta App secret
    - Reject invalid requests with appropriate error responses
    - _Requirements: 2.1, 2.4_
  


  - [x] 2.3 Add WhatsApp access token validation

    - Validate access token before making API calls
    - Implement token refresh logic if needed
    - Log authentication attempts for monitoring





    - _Requirements: 2.3, 2.5_
  
  - [x] 2.4 Test webhook functionality standalone

    - Create test script to simulate WhatsApp webhook requests


    - Test GET request webhook verification with challenge response
    - Test POST request with mock WhatsApp message payload
    - Verify signature validation works with test data
    - Test webhook endpoint locally before deployment


    - _Requirements: 2.1, 2.2, 2.4_

- [ ] 3. Create message processing system
  - [x] 3.1 Implement message parser and router



    - Parse WhatsApp webhook payload structure


    - Extract message content, sender info, and metadata
    - Route messages based on conversation state and content





    - _Requirements: 3.1, 1.4_
  
  - [x] 3.2 Build conversation state management



    - Create data models for conversation state and customer profiles


    - Implement state persistence in DynamoDB
    - Handle state transitions between bot and human modes
    - _Requirements: 1.4, 5.4, 8.2_
  


  - [x] 3.3 Implement lead capture and management



    - Prompt new users for their name at conversation start





    - Store customer profile data (name, phone, conversation summary)
    - Track conversation topics and business interests
    - Update lead status based on engagement and appointments
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_


  
  - [x] 3.4 Add message queuing and retry logic



    - Implement message queue for failed processing
    - Add exponential backoff for retries
    - Handle RAG service unavailability scenarios
    - _Requirements: 3.3, 3.4_

- [ ] 4. Integrate RAG agent with knowledge base
  - [x] 4.1 Create RAG service client



    - Implement HTTP client for RAG API calls
    - Handle authentication and request formatting
    - Add timeout and error handling for RAG requests
    - _Requirements: 1.2, 1.5_
  
  - [x] 4.2 Process RAG responses and confidence scoring



    - Parse RAG response format and extract confidence scores
    - Implement logic to trigger human handover based on confidence
    - Format RAG responses for WhatsApp message sending
    - _Requirements: 1.3, 5.1_
  
  - [ ]* 4.3 Add RAG service health monitoring
    - Implement health check endpoint calls
    - Monitor response times and success rates
    - Log RAG service performance metrics
    - _Requirements: 4.2, 4.4_

- [ ] 5. Implement conversion-focused response system
  - [x] 5.1 Build conversion opportunity detection



    - Analyze customer messages for business opportunities
    - Detect when users need personalized assistance
    - Identify moments to offer call back or appointment options
    - _Requirements: 7.3, 7.5_
  
  - [x] 5.2 Create conversion response templates



    - Build response templates that offer call back and appointment options
    - Format persuasive messages that guide users toward conversion
    - Implement natural conversation flow toward business outcomes
    - _Requirements: 7.2, 7.4_

- [x] 6. Configure sales agent personality





  - [x] 6.1 Create sales agent personality prompt



    - Design polite and persuasive sales agent instructions for RAG
    - Configure conversation style that explores customer needs naturally
    - Implement prompts that guide toward call back and appointment offers
    - _Requirements: 7.1, 7.2, 7.4_

- [-] 7. Implement call back request system


  - [x] 7.1 Create call back request handler

    - Detect call back requests in user messages
    - Collect customer preferences for call back timing
    - Store call back requests in DynamoDB with customer details
    - _Requirements: 8.1, 8.2_
  

  - [x] 7.2 Build call back notification system


    - Send SNS notifications to agent email for call back requests
    - Include customer details, preferred time, and conversation context
    - Update lead status to high priority for call back requests
    - _Requirements: 8.3, 8.4, 8.5_

- [ ] 8. Implement appointment link system
  - [x] 8.1 Create appointment link handler



    - Detect appointment booking requests in user messages
    - Retrieve booking links from knowledge base via RAG agent
    - Format and send booking links with instructions
    - _Requirements: 6.1, 6.2, 6.3_
  
  - [x] 8.2 Add appointment link tracking



    - Track when appointment links are shared
    - Update lead status when booking links are requested
    - Log appointment link metrics for business analytics
    - _Requirements: 6.4, 6.5_

- [ ] 9. Create WhatsApp response manager
  - [x] 9.1 Implement WhatsApp API client



    - Create HTTP client for WhatsApp Business API
    - Handle message sending with proper formatting
    - Implement rate limiting and retry logic for API calls
    - _Requirements: 1.3, 3.4_
  
  - [x] 9.2 Build message formatting and templates





    - Create templates for different response types
    - Format appointment confirmations and reminders
    - Handle message length limits and text formatting
    - _Requirements: 6.4, 7.5_
  
  - [x] 9.3 Add error handling for message delivery



    - Handle WhatsApp API errors and rate limits
    - Implement fallback messages for delivery failures
    - Log message delivery status for monitoring
    - _Requirements: 3.4, 4.3_

- [ ] 10. Configure deployment and monitoring
  - [x] 10.1 Set up environment configuration


    - Create configuration management for different environments
    - Implement environment variable validation
    - Add configuration for WhatsApp, Bedrock, and SNS services
    - _Requirements: 10.1, 10.5_


  
  - [ ] 10.2 Deploy webhook endpoint to AWS
    - Deploy Lambda function with API Gateway
    - Get the public webhook URL from API Gateway
    - Ensure webhook endpoint is publicly accessible
    - Test webhook endpoint responds to GET requests
    - _Requirements: 10.2_
  
  - [x] 10.3 Configure Meta Developer Portal

    - Log into Meta Developer Portal with your Meta App
    - Navigate to WhatsApp > Configuration > Webhooks
    - Set Callback URL to your deployed API Gateway endpoint
    - Set Verify Token to match your WHATSAPP_VERIFY_TOKEN environment variable
    - Subscribe to 'messages' webhook events
    - Test webhook verification from Meta portal
    - _Requirements: 2.1, 2.2_
  


  - [ ] 10.4 Add logging and monitoring
    - Implement structured logging for all components
    - Add performance metrics tracking
    - Create health check endpoints for system monitoring
    - _Requirements: 4.1, 4.2, 4.4_

- [ ]* 11. Testing and validation
  - [ ]* 9.1 Write unit tests for core components
    - Test webhook handler with mock WhatsApp payloads
    - Test message processing and routing logic
    - Test RAG integration and response handling
    - _Requirements: All requirements validation_
  
  - [ ]* 9.2 Create integration tests
    - Test end-to-end message flow from webhook to response
    - Test human handover scenarios
    - Test appointment booking workflows
    - _Requirements: All requirements validation_