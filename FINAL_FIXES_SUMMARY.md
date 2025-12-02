# Final Fixes - Duplicate Message Prevention & Timeout Handling

**Deployment Date:** November 26, 2025  
**Status:** ✅ Successfully Deployed

## Issue Investigation: CloudWatch Logs Analysis

### Root Cause Discovered:

**WhatsApp sent the same message 4 times**, triggering 4 separate Lambda invocations:

```
18:14:42 - First processing
18:14:49 - Second processing (6 seconds later)  
18:14:55 - Third processing (6 seconds later)
18:15:02 - Fourth processing (7 seconds later)
```

**Evidence:**
- Same messageId: `wamid.HBgMOTY2NTQ3OTI0OTgxFQIAEhgUM0FDMkQ0REM5N0Y4NjIzRERCMjkA`
- Our logs showed: "Duplicate message detected, may have been processed already"
- But processing continued anyway, resulting in 3-4 similar responses

### Why It Happened:

1. **WhatsApp Retry Behavior** - WhatsApp retries webhook deliveries if it doesn't receive a 200 response quickly enough
2. **Slow RAG Queries** - Bedrock RAG queries taking too long (>5 seconds) caused WhatsApp to retry
3. **Weak Duplicate Detection** - Our duplicate check only warned but didn't prevent processing
4. **MessageId Not Tracked** - We generated new messageIds instead of using WhatsApp's actual messageId

---

## Fixes Implemented:

### 1. ✅ Proper Duplicate Detection by MessageId

**Problem:** Duplicate check only looked at message text, not the unique messageId

**Solution:**
- Modified `message-processor.ts` to check messageId BEFORE processing
- If messageId exists in recent context (last 10 messages), skip processing entirely
- Added secondary check for duplicate text as fallback

**Code Changes:**
```typescript
// Check if messageId was already processed
const messageAlreadyProcessed = recentMessages.some(msg => 
  msg.messageId === message.messageId
);

if (messageAlreadyProcessed) {
  logger.warn('Duplicate message detected by messageId - SKIPPING processing');
  return true; // Skip processing
}
```

### 2. ✅ Store Actual WhatsApp MessageId

**Problem:** We generated new messageIds instead of using WhatsApp's messageId

**Solution:**
- Modified `addMessageToContext()` to accept optional messageId parameter
- Pass actual WhatsApp messageId when adding user messages to context
- This enables accurate duplicate detection

**Code Changes:**
```typescript
// conversation-state.ts
async addMessageToContext(
  userId: string, 
  message: string, 
  isUser: boolean = true,
  messageId?: string  // NEW: Accept actual messageId
): Promise<boolean>

// message-processor.ts
await conversationStateService.addMessageToContext(
  message.from, 
  message.text, 
  true, 
  message.messageId  // Pass actual WhatsApp messageId
);
```

### 3. ✅ RAG Query Timeout Handling

**Problem:** Slow RAG queries (>25 seconds) cause WhatsApp to retry, creating duplicates

**Solution:**
- Added 25-second timeout wrapper around RAG queries
- Lambda has 30s timeout, so 25s gives buffer for cleanup
- Timeout triggers fallback response instead of hanging

**Code Changes:**
```typescript
async queryKnowledgeBase(...): Promise<RAGResponse> {
  const TIMEOUT_MS = 25000; // 25 seconds
  
  return Promise.race([
    this.executeRAGQuery(query, conversationContext, customerName),
    this.createTimeoutPromise(TIMEOUT_MS)
  ]);
}
```

### 4. ✅ CloudWatch Logs Investigation Script

**Created:** `scripts/check-cloudwatch-logs.js`

**Features:**
- Searches CloudWatch logs for specific patterns
- Identifies duplicate message processing
- Groups messages by messageId to find retries
- Helps diagnose future issues

**Usage:**
```bash
node scripts/check-cloudwatch-logs.js
```

---

## Expected Behavior After Fixes:

### Before:
```
User: "What are your services"
WhatsApp: Sends message (messageId: ABC123)
Lambda 1: Processes message, RAG takes 8 seconds
WhatsApp: No response yet, retries (same messageId: ABC123)
Lambda 2: Processes SAME message again
WhatsApp: Still no response, retries again
Lambda 3: Processes SAME message AGAIN
Result: 3 similar responses sent
```

### After:
```
User: "What are your services"
WhatsApp: Sends message (messageId: ABC123)
Lambda 1: Processes message, stores messageId in context
WhatsApp: Retries (same messageId: ABC123)
Lambda 2: Checks messageId, finds it in context, SKIPS processing
WhatsApp: Retries again
Lambda 3: Checks messageId, finds it in context, SKIPS processing
Result: Only 1 response sent ✅
```

---

## Testing Recommendations:

1. **Test Duplicate Prevention:**
   - Send a message
   - If WhatsApp retries, verify only 1 response is sent
   - Check logs for "Duplicate message detected by messageId - SKIPPING processing"

2. **Test Timeout Handling:**
   - Send a complex query that might take time
   - Verify response comes within 25 seconds or fallback is triggered
   - Check logs for "RAG query timeout" if timeout occurs

3. **Monitor CloudWatch:**
   - Run `node scripts/check-cloudwatch-logs.js` periodically
   - Look for patterns of duplicate processing
   - Verify messageId-based detection is working

---

## Files Modified:

1. **src/services/message-processor.ts**
   - Enhanced duplicate detection with messageId check
   - Added early return for duplicates
   - Pass actual messageId to context

2. **src/services/conversation-state.ts**
   - Added optional messageId parameter to `addMessageToContext()`
   - Use provided messageId instead of generating new one

3. **src/services/bedrock-rag.ts**
   - Added timeout wrapper (25 seconds)
   - Created timeout promise handler
   - Refactored query execution into separate method

4. **scripts/check-cloudwatch-logs.js** (NEW)
   - CloudWatch logs investigation tool
   - Duplicate message detection
   - Message processing analysis

---

## Deployment Status:

✅ **All fixes deployed and live!**

- Duplicate detection: ACTIVE
- MessageId tracking: ACTIVE  
- RAG timeout handling: ACTIVE (25s)
- CloudWatch monitoring: AVAILABLE

---

## Summary:

The "3 similar responses" issue was caused by WhatsApp retrying webhook deliveries when RAG queries took too long. We've now implemented:

1. Proper duplicate detection using WhatsApp's messageId
2. Timeout handling to prevent slow queries
3. Monitoring tools to diagnose future issues

This should completely eliminate duplicate responses even when WhatsApp retries deliveries.

**Next Steps:** Monitor production for a few days to confirm the fixes are working as expected.
