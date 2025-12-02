# Design Document

## Overview

The WhatsApp-RAG Integration System is a cloud-based service that connects WhatsApp Business API with a Retrieval-Augmented Generation (RAG) agent through webhook communication. The system provides intelligent customer support with human handover capabilities and appointment booking functionality.

The architecture follows a microservices pattern with clear separation of concerns: webhook handling, message processing, RAG integration, human handover management, and calendar integration.

## Architecture

### High-Level Architecture

```mermaid
graph TB
    WA[WhatsApp Business API] --> WH[Webhook Handler]
    WH --> MP[Message Processor]
    MP --> RAG[RAG Agent]
    MP --> HH[Human Handover System]
    MP --> CAL[Calendar Integration]
    
    RAG --> KB[Knowledge Base]
    HH --> HA[Human Agents]
    CAL --> CS[Calendar Service]
    
    MP --> RM[Response Manager]
    RM --> WA
    
    WH --> AUTH[Authentication Service]
    MP --> QUEUE[Message Queue]
    
    subgraph "Cloud Infrastructure"
        WH
        MP
        RAG
        HH
        CAL
        RM
        AUTH
        QUEUE
        KB
    end
```

### Component Architecture

The system is designed as a serverless/containerized application with the following layers:

1. **API Layer**: Webhook endpoints for WhatsApp integration
2. **Processing Layer**: Message routing and business logic
3. **Integration Layer**: RAG agent, calendar services, and human handover
4. **Data Layer**: Knowledge base, conversation state, and appointment data
5. **Infrastructure Layer**: Authentication, logging, and monitoring

## Components and Interfaces

### 1. Webhook Handler

**Responsibilities:**
- Receive WhatsApp webhook events
- Verify webhook signatures and authentication
- Handle webhook verification challenges
- Route events to Message Processor

**Interfaces:**
```typescript
interface WebhookHandler {
  handleWebhook(request: WebhookRequest): Promise<WebhookResponse>
  verifySignature(payload: string, signature: string): boolean
  handleVerification(challenge: string): string
}

interface WebhookRequest {
  body: WhatsAppWebhookPayload
  headers: Record<string, string>
}

interface WhatsAppWebhookPayload {
  object: string
  entry: WebhookEntry[]
}
```

### 2. Message Processor

**Responsibilities:**
- Parse WhatsApp message events
- Determine message routing (RAG, human, calendar)
- Manage conversation state and context
- Handle message queuing and retry logic

**Interfaces:**
```typescript
interface MessageProcessor {
  processMessage(message: WhatsAppMessage): Promise<ProcessingResult>
  routeMessage(message: WhatsAppMessage, context: ConversationContext): MessageRoute
  updateConversationState(userId: string, state: ConversationState): Promise<void>
}

interface WhatsAppMessage {
  from: string
  text: string
  timestamp: number
  messageId: string
  type: 'text' | 'image' | 'document'
}
```

### 3. RAG Agent Integration

**Responsibilities:**
- Send user queries to cloud RAG service
- Process RAG responses and confidence scores
- Handle RAG service failures and timeouts
- Manage knowledge base queries

**Interfaces:**
```typescript
interface RAGAgent {
  queryKnowledgeBase(query: string, context: string[]): Promise<RAGResponse>
  checkServiceHealth(): Promise<boolean>
}

interface RAGResponse {
  answer: string
  confidence: number
  sources: string[]
  suggestHumanHandover: boolean
}
```

### 4. Conversion System

**Responsibilities:**
- Detect when customers need personalized assistance
- Offer call back and appointment booking options
- Guide customers toward appropriate conversion paths
- Track conversion option presentations

**Interfaces:**
```typescript
interface ConversionSystem {
  detectConversionOpportunity(message: string, context: ConversationContext): ConversionOpportunity
  offerConversionOptions(userId: string, opportunity: ConversionOpportunity): Promise<string>
  trackConversionOptionOffered(userId: string, options: string[]): Promise<void>
}

interface ConversionOpportunity {
  type: 'callback' | 'appointment' | 'both' | 'none'
  confidence: number
  reason: string
  suggestedMessage: string
}
```

### 5. Sales Agent System

**Responsibilities:**
- Configure RAG agent with sales personality and persuasive instructions
- Guide conversations toward consultation appointments and call backs
- Implement natural conversation flow with sales techniques
- Identify conversion opportunities in customer inquiries

**Interfaces:**
```typescript
interface SalesAgentSystem {
  getSalesPersonalityPrompt(): string
  identifyConversionOpportunity(message: string, context: ConversationContext): ConversionOpportunity
  generatePersuasiveResponse(query: string, opportunity: ConversionOpportunity): Promise<string>
}

interface ConversionOpportunity {
  type: 'consultation' | 'callback' | 'appointment' | 'none'
  confidence: number
  suggestedAction: string
}
```

### 6. Call Back System

**Responsibilities:**
- Handle customer call back requests
- Collect call back preferences and contact information
- Send SNS notifications to agents for call back requests
- Track call back request status

**Interfaces:**
```typescript
interface CallBackSystem {
  requestCallBack(userId: string, preferences: CallBackPreferences): Promise<CallBackRequest>
  sendAgentNotification(callBackRequest: CallBackRequest): Promise<void>
  updateCallBackStatus(requestId: string, status: CallBackStatus): Promise<void>
}

interface CallBackPreferences {
  preferredTime: string
  phoneNumber: string
  urgency: 'low' | 'medium' | 'high'
  topic: string
}

interface CallBackRequest {
  id: string
  userId: string
  customerName: string
  phoneNumber: string
  preferredTime: string
  topic: string
  urgency: 'low' | 'medium' | 'high'
  status: CallBackStatus
  createdAt: Date
}

type CallBackStatus = 'pending' | 'scheduled' | 'completed' | 'cancelled'
```

### 7. Appointment Link System

**Responsibilities:**
- Retrieve appointment booking links from knowledge base
- Track appointment link sharing for lead qualification
- Provide booking instructions to users

**Interfaces:**
```typescript
interface AppointmentLinkSystem {
  getBookingLink(serviceType?: string): Promise<string>
  trackLinkShared(userId: string, linkType: string): Promise<void>
  getBookingInstructions(): string
}
```

### 6. Response Manager

**Responsibilities:**
- Format responses for WhatsApp API
- Send messages via WhatsApp Business API
- Handle API rate limits and retries
- Manage message templates and formatting

**Interfaces:**
```typescript
interface ResponseManager {
  sendTextMessage(to: string, text: string): Promise<MessageResult>
  sendTemplateMessage(to: string, template: MessageTemplate): Promise<MessageResult>
  sendAppointmentConfirmation(to: string, appointment: Appointment): Promise<MessageResult>
}
```

## Data Models

### Conversation State
```typescript
interface ConversationState {
  userId: string
  currentMode: 'bot'

  context: string[]
  lastActivity: Date

  leadProfile?: CustomerProfile
}

interface CustomerProfile {
  id: string
  phoneNumber: string
  name?: string
  firstContactDate: Date
  conversationSummary: string
  topics: string[]
  interests: string[]
  leadStatus: 'new' | 'engaged' | 'qualified' | 'high_priority' | 'converted'
  businessInquiries: string[]
  appointmentLinksShared: number
  callBackRequests: CallBackRequest[]
  conversionOpportunities: ConversionOpportunity[]
}


```

### Configuration
```typescript
interface SystemConfig {
  whatsapp: {
    accessToken: string
    webhookVerifyToken: string
    phoneNumberId: string
    businessAccountId: string
  }
  rag: {
    endpoint: string
    apiKey: string
    confidenceThreshold: number
  }

  handover: {
    enableAutoHandover: boolean
    confidenceThreshold: number
    agentNotificationWebhook?: string
  }
}
```

## Error Handling

### Error Categories and Responses

1. **WhatsApp API Errors**
   - Rate limiting: Implement exponential backoff
   - Invalid tokens: Log error and alert administrators
   - Message delivery failures: Retry with different message format

2. **RAG Service Errors**
   - Service unavailable: Queue message for retry, send fallback response
   - Timeout: Send "processing" message, continue with retry
   - Low confidence: Trigger human handover flow

3. **Calendar Service Errors**
   - API failures: Inform user of temporary unavailability
   - Double booking: Suggest alternative times
   - Invalid appointments: Validate input and provide clear error messages

4. **Human Handover Errors**
   - No agents available: Queue conversation and notify user of wait time
   - Agent disconnection: Reassign to another agent or return to bot

### Retry Strategy
```typescript
interface RetryConfig {
  maxAttempts: 3
  backoffMultiplier: 2
  initialDelay: 1000 // milliseconds
  maxDelay: 30000
}
```

## Testing Strategy

### Unit Testing
- Test individual components in isolation
- Mock external service dependencies
- Focus on business logic and error handling
- Target 80%+ code coverage

### Integration Testing
- Test webhook endpoint with WhatsApp simulator
- Test RAG agent integration with mock responses
- Test calendar service integration with test calendars
- Test human handover workflows

### End-to-End Testing
- Simulate complete user conversations
- Test appointment booking flows
- Test handover scenarios
- Test error recovery scenarios

### Performance Testing
- Load test webhook endpoints
- Test concurrent message processing
- Measure RAG response times
- Test calendar API rate limits

## Security Considerations

### Authentication and Authorization
- Verify WhatsApp webhook signatures using HMAC-SHA256
- Validate access tokens before API calls
- Implement API key rotation for RAG service
- Use OAuth 2.0 for calendar service authentication

### Data Protection
- Encrypt conversation data at rest
- Use HTTPS for all external communications
- Implement data retention policies
- Anonymize logs and monitoring data

### Rate Limiting and Abuse Prevention
- Implement per-user message rate limits
- Monitor for spam patterns
- Implement CAPTCHA for appointment bookings if needed
- Log and alert on suspicious activity

## Deployment and Infrastructure

### Cloud Architecture
- **Compute**: Serverless functions or containerized services
- **Storage**: NoSQL database for conversation state, SQL for appointments
- **Messaging**: Message queue for async processing
- **Monitoring**: Application performance monitoring and logging
- **CDN**: For webhook endpoint global availability

### Environment Configuration
```yaml
environments:
  development:
    whatsapp_webhook_url: "https://dev-api.example.com/webhook"
    rag_endpoint: "https://dev-rag.example.com"
  
  production:
    whatsapp_webhook_url: "https://api.example.com/webhook"
    rag_endpoint: "https://rag.example.com"
```

### Scaling Considerations
- Horizontal scaling for webhook handlers
- Auto-scaling based on message volume
- Database connection pooling
- Caching for frequently accessed data
- Load balancing for high availability