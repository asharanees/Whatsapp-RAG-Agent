# WhatsApp RAG Integration

A serverless WhatsApp Business API integration with AWS Bedrock RAG agent for intelligent customer support and lead generation.

## Features

- 🤖 AI-powered responses using AWS Bedrock
- 🔄 RAG loop prevention with intelligent monitoring
- 📞 Call back request system with SNS notifications
- 📅 Appointment booking link sharing
- 👥 Lead capture and management
- 🔒 Secure webhook verification
- ☁️ Serverless AWS deployment
- 📊 Comprehensive health monitoring and metrics

## Prerequisites

- Node.js 18+
- AWS CLI configured
- WhatsApp Business API access
- Meta Developer Account

## Setup

1. **Clone and install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env
   # Edit .env with your actual values
   ```

3. **Set your business name**
   ```bash
   # In .env file, set a unique business name (lowercase, hyphens allowed)
   BUSINESS_NAME=my-awesome-business
   ```
   This ensures all AWS resources are unique to your business.

4. **Deploy to AWS**
   ```bash
   npm run deploy
   ```

5. **Configure WhatsApp webhook**
   - Get your webhook URL from deployment output
   - Configure in Meta Developer Portal

## Environment Variables

### Required Variables

- `BUSINESS_NAME`: Unique identifier for your business (lowercase, hyphens allowed)
- `WHATSAPP_ACCESS_TOKEN`: From Meta Developer Portal
- `WHATSAPP_VERIFY_TOKEN`: Your chosen webhook verification token
- `WHATSAPP_PHONE_NUMBER_ID`: From Meta Developer Portal
- `BEDROCK_KNOWLEDGE_BASE_ID`: Your AWS Bedrock knowledge base ID
- `AGENT_EMAIL`: Email for call back notifications

### Optional RAG Loop Prevention Configuration

The system includes advanced loop prevention to ensure high-quality conversations:

- `RAG_POST_PROCESSING_ENABLED`: Enable response post-processing (default: enabled)
- `RAG_MAX_RESPONSE_LENGTH`: Maximum response length in characters (default: 1000)
- `LOOP_DETECTION_ENABLED`: Enable loop detection monitoring (default: true)
- `LOOP_DETECTION_LENGTH_THRESHOLD`: Max % response length increase (default: 50)
- `LOOP_DETECTION_PATTERN_THRESHOLD`: Repetitions before flagging loop (default: 3)
- `RAG_MAX_CONTEXT_MESSAGES`: Max user messages in context (default: 3)
- `BEDROCK_RESPONSE_STYLE`: Response style - strict or creative (default: strict)

See `.env.example` for complete configuration options and `RAG_LOOP_PREVENTION_MIGRATION.md` for detailed documentation.

### AWS Resources Created

All resources will be prefixed with your business name:
- DynamoDB Table: `{business-name}-whatsapp-conversations`
- SNS Topic: `{business-name}-whatsapp-notifications`
- Lambda Functions: `{business-name}-whatsapp-rag-webhook`

See `.env.example` for complete configuration.

## Development

```bash
# Build TypeScript
npm run build

# Run locally
npm run dev

# Run tests
npm test
```

## Architecture

- **AWS Lambda**: Serverless webhook handler
- **API Gateway**: Public webhook endpoint
- **DynamoDB**: Conversation state and lead storage
- **Bedrock**: RAG agent with knowledge base (strict mode)
- **SNS**: Agent notifications for call backs
- **Loop Detection**: Real-time monitoring of conversation patterns
- **Response Post-Processor**: Personality application after RAG generation

### RAG Loop Prevention

The system implements comprehensive loop prevention:

1. **Minimal Prompt Template**: Uses `{input}` format without `$search_results$` placeholder
2. **Strict Response Mode**: Prioritizes knowledge base content over creative generation
3. **Context Filtering**: Only user messages included in RAG context (max 3)
4. **Post-Processing**: Personality applied after RAG, not in prompt
5. **Loop Detection**: Monitors response length trends and pattern repetition
6. **Simplified Fallbacks**: Brief responses without conversion prompts

See `RAG_LOOP_PREVENTION_MIGRATION.md` for detailed information.

## License

MIT