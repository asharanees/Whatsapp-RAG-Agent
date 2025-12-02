# Bedrock RAG Response Fix - Deployment Summary

## Date
November 27, 2025

## Critical Issues Identified

1. **8-minute delays** - RAG queries taking too long, causing WhatsApp to retry webhooks
2. **Template string responses** - Bedrock returning raw prompt template instead of generated answers
3. **Unsolicited messages after closing** - Bot continuing to process and respond after user says "bye"

## Root Causes

### Issue 1: Template String Responses
**Problem**: Bedrock was returning the literal prompt template `$search_results$\n\n$input$` instead of processing it and generating a response.

**Root Cause**: The custom `generationConfiguration` with a minimal `promptTemplate` was not providing sufficient instructions for the LLM to understand it should generate a response based on the retrieved documents.

**Solution**: Removed the custom `generationConfiguration` entirely and let Bedrock use its default prompt template, which properly instructs the LLM to process retrieved documents and generate responses.

### Issue 2: RAG Processing on Closed Conversations
**Problem**: The system was executing expensive RAG queries even after conversations were marked as closed.

**Root Cause**: No state validation before RAG query execution in `handleRAGQuery` method.

**Solution**: Added conversation state guard at the beginning of `handleRAGQuery` to prevent processing closed/inactive conversations.

## Changes Made

### 1. src/services/bedrock-rag.ts

#### Removed Custom Prompt Template Configuration
```typescript
// BEFORE - Custom template causing issues
generationConfiguration: {
  promptTemplate: {
    textPromptTemplate: this.getContextualSalesPrompt()
  }
}

// AFTER - Using Bedrock's default template
// Removed generationConfiguration - let Bedrock use default prompt template
// The default template properly instructs the LLM to generate responses
// Custom templates were causing Bedrock to return raw template strings
```

#### Added Template String Detection
```typescript
// Check if response looks like a template string (debugging)
if (rawRagResponse.includes('$search_results$') || rawRagResponse.includes('$input$')) {
  logger.error('RAG returned template string instead of generated response!', {
    responsePreview: rawRagResponse.substring(0, 200),
    usingDefaultTemplate: true,
    modelId: this.modelId,
    knowledgeBaseId: this.knowledgeBaseId
  });
}
```

#### Enhanced Response Logging
```typescript
logger.info('Applied post-processing to RAG response', {
  rawLength: rawRagResponse.length,
  processedLength: processedResponse.length,
  lengthChange: processedResponse.length - rawRagResponse.length,
  responsePreview: processedResponse.substring(0, 100) // Added preview
});
```

#### Removed Unused Method
- Deleted `getContextualSalesPrompt()` method since we're using Bedrock's default template

### 2. src/services/message-processor.ts

#### Added Conversation State Guard
```typescript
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
    return '';
  }
  
  // ... rest of RAG processing
}
```

#### Enhanced RAG Query Logging
```typescript
logger.info('Processing RAG query', {
  from: message.from,
  queryLength: message.text.length,
  contextLength: conversationState.context.length,
  conversationStatus: conversationState.conversationStatus // Added status
});
```

## Expected Outcomes

### 1. Proper Response Generation
- Bedrock will now generate actual responses based on retrieved knowledge
- No more template strings returned to customers
- Responses will be natural language answers

### 2. Faster Response Times
- Using Bedrock's optimized default template should improve processing speed
- State guards prevent unnecessary RAG queries on closed conversations
- Existing 25-second timeout still in place as safety net

### 3. No Unsolicited Messages
- State guard prevents RAG processing after conversation closing
- Bot will only send closing message and stop
- Reopening conversations will work normally with greeting + processing

## Testing Recommendations

1. **Test normal RAG flow**: Send a product question and verify you get a proper answer (not template strings)
2. **Test closing flow**: Say "bye" and verify only closing message is sent, no follow-up RAG responses
3. **Test reopening**: After closing, send a new message and verify greeting + proper response
4. **Monitor response times**: Check CloudWatch logs for RAG query durations
5. **Check for template strings**: Monitor logs for the error message about template strings

## Monitoring

Watch for these log messages:

### Success Indicators
```
"RAG request configuration" with "usingDefaultPromptTemplate": true
"Applied post-processing to RAG response" with responsePreview showing actual content
"Knowledge base query completed" with reasonable responseLength
```

### Warning Indicators
```
"RAG returned template string instead of generated response!" - Should NOT appear
"Prevented RAG query on closed/inactive conversation" - Expected when closing works correctly
"RAG query timeout" - Should be rare now
```

## Deployment

```bash
npm run build
npm run deploy
```

Deployed to: `sunshadesshuttersuk-whatsapp-rag-dev`
Region: `us-east-1`
Endpoint: `https://uua26ouss2.execute-api.us-east-1.amazonaws.com/dev/webhook`

## Rollback Plan

If issues persist:
1. The previous version is available in git history
2. Key change to revert: Re-add `generationConfiguration` with a better prompt template
3. Alternative: Try Bedrock's `ORCHESTRATION` type instead of `KNOWLEDGE_BASE`

## Notes

- The default Bedrock template is optimized and tested by AWS
- Custom templates require very specific formatting that we were missing
- State guards are defensive programming - conversations should already be reopened before RAG
- The 25-second timeout remains as a safety mechanism
