import { SystemConfig } from '../types';

/**
 * Parse button configuration from environment variable
 * Format: "button_id:Button Label"
 */
const parseButtonConfig = (configString: string): { id: string; label: string } => {
  const [id, label] = configString.split(':');
  return {
    id: id?.trim() || 'unknown',
    label: label?.trim() || 'Unknown'
  };
};

export const getConfig = (): SystemConfig => {
  // Validate required environment variables
  const requiredEnvVars = [
    'BUSINESS_NAME',
    'BEDROCK_MODEL_ID',
    'BEDROCK_KNOWLEDGE_BASE_ID',
    'WHATSAPP_ACCESS_TOKEN',
    'WHATSAPP_VERIFY_TOKEN',
    'WHATSAPP_PHONE_NUMBER_ID',
    'WHATSAPP_APP_SECRET',
    'AGENT_EMAIL'
  ];

  const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);
  
  if (missingVars.length > 0) {
    throw new Error(`Missing required environment variables: ${missingVars.join(', ')}`);
  }

  const businessName = process.env.BUSINESS_NAME!;
  const region = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'us-east-1';
  
  return {
    businessName,
    whatsapp: {
      accessToken: process.env.WHATSAPP_ACCESS_TOKEN!,
      webhookVerifyToken: process.env.WHATSAPP_VERIFY_TOKEN!,
      phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID!,
      appSecret: process.env.WHATSAPP_APP_SECRET!,
    },
    bedrock: {
      modelId: process.env.BEDROCK_MODEL_ID!,
      knowledgeBaseId: process.env.BEDROCK_KNOWLEDGE_BASE_ID!,
      region,
    },
    sns: {
      topicArn: process.env.SNS_TOPIC_ARN || `arn:aws:sns:${region}:${process.env.AWS_ACCOUNT_ID || '123456789012'}:${businessName}-whatsapp-notifications`,
      agentEmail: process.env.AGENT_EMAIL!,
    },
    dynamodb: {
      conversationsTable: process.env.DYNAMODB_TABLE_CONVERSATIONS || `${businessName}-whatsapp-conversations`,
    },
    salesPersonality: {
      tone: (process.env.SALES_AGENT_TONE as any) || 'consultative',
      industry: process.env.SALES_AGENT_INDUSTRY || 'technology',
      aggressiveness: (process.env.SALES_AGGRESSIVENESS as any) || 'medium',
    },
    businessInfo: {
      location: process.env.BUSINESS_LOCATION || '',
      phone: process.env.BUSINESS_PHONE || '',
      email: process.env.BUSINESS_EMAIL || '',
      hours: process.env.BUSINESS_HOURS || '',
      website: process.env.BUSINESS_WEBSITE || '',
      bookingLink: process.env.BOOKING_LINK || '',
      productCatalogueUrl: process.env.PRODUCT_CATALOGUE_URL || '',
    },
    quickResponseKeywords: {
      location: (process.env.LOCATION_KEYWORDS || '').split(',').map(k => k.trim().toLowerCase()),
      contact: (process.env.CONTACT_KEYWORDS || '').split(',').map(k => k.trim().toLowerCase()),
      hours: (process.env.HOURS_KEYWORDS || '').split(',').map(k => k.trim().toLowerCase()),
      booking: (process.env.BOOKING_KEYWORDS || '').split(',').map(k => k.trim().toLowerCase()),
    },
    interactiveButtons: {
      bookConsultation: parseButtonConfig(process.env.BUTTON_BOOK_CONSULTATION || 'book_consultation:📅 Book Consultation'),
      requestCallback: parseButtonConfig(process.env.BUTTON_REQUEST_CALLBACK || 'request_callback:📞 Request Callback'),
      viewCatalogue: parseButtonConfig(process.env.BUTTON_VIEW_CATALOGUE || 'view_catalogue:📖 View Catalogue'),
    },
    commonQuestions: {
      shutterTypes: (process.env.SHUTTER_TYPES || '').split(',').map(t => t.trim()).filter(t => t),
      blindTypes: (process.env.BLIND_TYPES || '').split(',').map(t => t.trim()).filter(t => t),
      productsAndServices: (process.env.PRODUCTS_AND_SERVICES || '').split(',').map(s => s.trim()).filter(s => s),
    },
    ragFormatting: {
      useBulletPoints: process.env.RAG_USE_BULLET_POINTS === 'true',
      conciseMode: process.env.RAG_CONCISE_MODE === 'true',
    },
    conversationClosing: {
      inactivityHours: parseInt(process.env.CONVERSATION_INACTIVITY_HOURS || '24', 10),
    },
  };
};

// Export singleton config instance
export const config = getConfig();