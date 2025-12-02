// WhatsApp API Types
export interface WhatsAppMessage {
  from: string;
  text: string;
  timestamp: number;
  messageId: string;
  type: 'text' | 'image' | 'document';
}

export interface WhatsAppWebhookPayload {
  object: string;
  entry: WebhookEntry[];
}

export interface WebhookEntry {
  id: string;
  changes: WebhookChange[];
}

export interface WebhookChange {
  value: {
    messages?: WhatsAppMessagePayload[];
    metadata?: {
      display_phone_number: string;
      phone_number_id: string;
    };
  };
  field: string;
}

export interface WhatsAppMessagePayload {
  from: string;
  id: string;
  timestamp: string;
  text?: {
    body: string;
  };
  image?: {
    caption?: string;
    id: string;
  };
  document?: {
    caption?: string;
    filename?: string;
    id: string;
  };
  video?: {
    caption?: string;
    id: string;
  };
  type: string;
}

// RAG Agent Types
export interface RAGResponse {
  answer: string;
  confidence: number;
  sources: string[];
  suggestHumanHandover: boolean;
  loopDetection?: LoopDetectionResult;
}

// Loop Detection Types
export interface LoopDetectionResult {
  isLoopDetected: boolean;
  confidence: number;
  reason: string;
  suggestHandover: boolean;
}

// Conversation State Types
export interface ConversationState {
  userId: string;
  currentMode: 'bot';
  context: ConversationMessage[];
  lastActivity: Date;
  leadProfile?: CustomerProfile;
  conversationStatus: 'active' | 'closing' | 'closed' | 'inactive';
  closedAt?: Date;
  lastUserMessageAt?: Date;
}

export interface ConversationMessage {
  timestamp: string;
  message: string;
  isUser: boolean;
  messageId: string;
}

export interface CustomerProfile {
  id: string;
  phoneNumber: string;
  name?: string;
  firstContactDate: Date;
  conversationSummary: string;
  topics: string[];
  interests: string[];
  leadStatus: 'new' | 'engaged' | 'qualified' | 'high_priority' | 'converted';
  businessInquiries: BusinessInquiry[];
  appointmentLinksShared: number;
  callBackRequests: CallBackRequest[];
  conversionOpportunities: ConversionOpportunity[];
}

export interface BusinessInquiry {
  inquiry: string;
  timestamp: string;
}

// Call Back System Types
export interface CallBackPreferences {
  preferredTime: string;
  phoneNumber: string;
  urgency: 'low' | 'medium' | 'high';
  topic: string;
}

export interface CallBackRequest {
  id: string;
  userId: string;
  customerName: string;
  phoneNumber: string;
  preferredTime: string;
  topic: string;
  urgency: 'low' | 'medium' | 'high';
  status: CallBackStatus;
  createdAt: Date;
}

export type CallBackStatus = 'pending' | 'scheduled' | 'completed' | 'cancelled';

// Conversion System Types
export interface ConversionOpportunity {
  type: 'callback' | 'appointment' | 'both' | 'none';
  confidence: number;
  reason: string;
  suggestedMessage: string;
}

// System Configuration Types
export interface SystemConfig {
  businessName: string;
  whatsapp: {
    accessToken: string;
    webhookVerifyToken: string;
    phoneNumberId: string;
    appSecret: string;
  };
  bedrock: {
    modelId: string;
    knowledgeBaseId: string;
    region: string;
  };
  sns: {
    topicArn: string;
    agentEmail: string;
  };
  dynamodb: {
    conversationsTable: string;
  };
  salesPersonality?: {
    tone: 'professional' | 'friendly' | 'consultative' | 'enthusiastic';
    industry: string;
    aggressiveness: 'low' | 'medium' | 'high';
  };
  businessInfo: {
    location: string;
    phone: string;
    email: string;
    hours: string;
    website: string;
    bookingLink: string;
    productCatalogueUrl: string;
  };
  quickResponseKeywords: {
    location: string[];
    contact: string[];
    hours: string[];
    booking: string[];
  };
  interactiveButtons: {
    bookConsultation: { id: string; label: string };
    requestCallback: { id: string; label: string };
    viewCatalogue: { id: string; label: string };
  };
  commonQuestions: {
    shutterTypes: string[];
    blindTypes: string[];
    productsAndServices: string[];
  };
  ragFormatting: {
    useBulletPoints: boolean;
    conciseMode: boolean;
  };
  conversationClosing: {
    inactivityHours: number;
  };
}

// Message Formatting Types
export interface MessageFormattingOptions {
  maxLength?: number;
  preserveFormatting?: boolean;
  splitOnSentences?: boolean;
  addEllipsis?: boolean;
  enableEmojis?: boolean;
  enableFormatting?: boolean;
  enableLineBreaks?: boolean;
}

export interface ResponseTemplate {
  message: string;
  tone: 'friendly' | 'professional' | 'urgent' | 'consultative';
  includesConversion: boolean;
  conversionType?: 'callback' | 'appointment' | 'both';
  isFormatted?: boolean;
  chunks?: string[];
}

export interface AppointmentDetails {
  type: string;
  date?: string;
  time?: string;
  duration?: string;
  location?: string;
  bookingLink?: string;
  confirmationId?: string;
}

export interface MessageTemplate {
  id: string;
  name: string;
  content: string;
  variables: string[];
  category: 'greeting' | 'confirmation' | 'reminder' | 'error' | 'conversion' | 'information';
  maxLength?: number;
  formatting?: MessageFormattingOptions;
}

// Message Delivery Error Handling Types
export interface DeliveryError {
  code: string;
  message: string;
  isRetryable: boolean;
  suggestedDelay?: number;
  fallbackMessage?: string;
}

export interface MessageDeliveryStatus {
  messageId?: string;
  status: 'sent' | 'failed' | 'rate_limited' | 'blocked' | 'invalid_recipient';
  error?: DeliveryError;
  attempts: number;
  timestamp: Date;
}

export interface FallbackMessageConfig {
  maxRetries: number;
  fallbackDelay: number;
  enableFallbackMessages: boolean;
  fallbackChannel?: 'sms' | 'email' | 'notification';
}

// API Response Types
export interface MessageResult {
  success: boolean;
  messageId?: string;
  error?: string;
  deliveryStatus?: MessageDeliveryStatus;
}

export interface WebhookResponse {
  statusCode: number;
  body: string;
  headers?: Record<string, string>;
}