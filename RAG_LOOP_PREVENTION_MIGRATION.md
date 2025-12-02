# RAG Loop Prevention - Migration Guide

## Overview

This guide helps you migrate existing deployments to the new RAG loop prevention system. The changes eliminate infinite loops, reduce response verbosity, and improve overall conversation quality.

## What Changed?

### 1. Prompt Template Simplification
- **Before**: Large prompt template with `$search_results$` placeholder and embedded personality
- **After**: Minimal `{input}` template with personality applied via post-processing
- **Impact**: Prevents recursive self-feeding and reduces prompt size by ~90%

### 2. Strict Response Mode
- **Before**: Default Bedrock response style (creative)
- **After**: Strict mode that prioritizes knowledge base content
- **Impact**: Reduces hallucination and keeps responses focused on actual knowledge

### 3. Conversation Context Filtering
- **Before**: Potential for bot messages to leak into context
- **After**: Strict validation ensuring only user messages in context (max 3)
- **Impact**: Eliminates recursive loops from bot responses feeding back into prompts

### 4. Response Post-Processing
- **Before**: Personality injected into RAG prompt template
- **After**: Personality applied after RAG generation via post-processor
- **Impact**: Separates concerns and prevents personality from dominating knowledge base content

### 5. Loop Detection Monitoring
- **Before**: No loop detection
- **After**: Active monitoring of response length trends and pattern repetition
- **Impact**: Automatic detection and handover suggestion when loops occur

### 6. Simplified Fallback Responses
- **Before**: Verbose fallbacks with conversion prompts
- **After**: Brief, direct fallbacks without triggering additional queries
- **Impact**: Prevents error conditions from causing recursive processing

---

## Migration Steps

### Step 1: Update Environment Variables

Add the new configuration options to your `.env` file:

```bash
# RAG Loop Prevention Configuration
RAG_POST_PROCESSING_ENABLED=enabled
RAG_MAX_RESPONSE_LENGTH=1000
RAG_REMOVE_CONVERSION_PROMPTS=true

LOOP_DETECTION_LENGTH_THRESHOLD=50
LOOP_DETECTION_PATTERN_THRESHOLD=3
LOOP_DETECTION_ENABLED=true

RAG_MAX_CONTEXT_MESSAGES=3
RAG_STRICT_CONTEXT_VALIDATION=true

BEDROCK_RESPONSE_STYLE=strict
RAG_USE_MINIMAL_PERSONALITY=true
```

**Note**: These are the recommended defaults. All settings are optional and will use sensible defaults if not specified.

### Step 2: Review Your Knowledge Base

The new strict mode relies more heavily on knowledge base content. Ensure your knowledge base:

- ✅ Contains comprehensive, accurate information
- ✅ Is well-structured and organized
- ✅ Covers common customer questions
- ✅ Does NOT contain previously generated bot responses

**Action**: Review and clean your Bedrock knowledge base if needed.

### Step 3: Test Conversation Flows

The changes affect how conversations flow. Test these scenarios:

1. **Multi-turn conversations** (5-10 exchanges)
   - Verify responses stay concise
   - Check for no pattern repetition
   - Confirm no length explosion

2. **Edge cases**
   - Questions outside knowledge base scope
   - Rapid-fire user messages
   - Long conversation histories

3. **Personality consistency**
   - Verify tone matches your brand
   - Check that personality is still present but not dominating

**Action**: Run the integration test:
```bash
node scripts/test-rag-loop-integration.js
```

### Step 4: Monitor Loop Detection Metrics

The new system exposes loop detection metrics via the health endpoint.

**Check metrics**:
```bash
curl https://your-api-gateway-url/health
```

**Look for**:
```json
{
  "loopDetection": {
    "enabled": true,
    "activeConversations": 5,
    "loopsDetected": 0,
    "averageResponseLength": 245
  }
}
```

**Action**: Set up CloudWatch alarms for loop detection events.

### Step 5: Deploy

Deploy the updated system:

```bash
npm run build
npm run deploy
```

**Deployment is backward compatible** - existing conversations will continue working with the new system.

---

## Configuration Reference

### Post-Processing Options

| Variable | Default | Description |
|----------|---------|-------------|
| `RAG_POST_PROCESSING_ENABLED` | `enabled` | Enable/disable response post-processing |
| `RAG_MAX_RESPONSE_LENGTH` | `1000` | Maximum response length in characters |
| `RAG_REMOVE_CONVERSION_PROMPTS` | `true` | Strip conversion language from responses |

**When to adjust**:
- Increase `RAG_MAX_RESPONSE_LENGTH` if legitimate responses are being truncated
- Set `RAG_REMOVE_CONVERSION_PROMPTS=false` if you want explicit conversion prompts

### Loop Detection Thresholds

| Variable | Default | Description |
|----------|---------|-------------|
| `LOOP_DETECTION_LENGTH_THRESHOLD` | `50` | Max % increase in response length |
| `LOOP_DETECTION_PATTERN_THRESHOLD` | `3` | Number of repetitions before flagging |
| `LOOP_DETECTION_ENABLED` | `true` | Enable/disable loop detection |

**When to adjust**:
- Lower `LOOP_DETECTION_LENGTH_THRESHOLD` (e.g., 30) for stricter detection
- Increase `LOOP_DETECTION_PATTERN_THRESHOLD` (e.g., 5) if getting false positives
- Set `LOOP_DETECTION_ENABLED=false` only for debugging

### Context Settings

| Variable | Default | Description |
|----------|---------|-------------|
| `RAG_MAX_CONTEXT_MESSAGES` | `3` | Max user messages in RAG context |
| `RAG_STRICT_CONTEXT_VALIDATION` | `true` | Throw error on bot messages in context |

**When to adjust**:
- Increase `RAG_MAX_CONTEXT_MESSAGES` (e.g., 5) for longer context windows
- Set `RAG_STRICT_CONTEXT_VALIDATION=false` only for debugging (not recommended)

### Bedrock Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `BEDROCK_RESPONSE_STYLE` | `strict` | Response style: strict or creative |
| `RAG_USE_MINIMAL_PERSONALITY` | `true` | Use concise personality prompt |

**When to adjust**:
- Use `BEDROCK_RESPONSE_STYLE=creative` if responses are too rigid (not recommended)
- Set `RAG_USE_MINIMAL_PERSONALITY=false` to use full personality prompt (not recommended)

---

## Troubleshooting

### Issue: Responses are too short or generic

**Cause**: Strict mode + minimal personality might be too restrictive

**Solution**:
1. First, enrich your knowledge base with more detailed content
2. If still too short, try: `RAG_MAX_RESPONSE_LENGTH=1500`
3. Last resort: `BEDROCK_RESPONSE_STYLE=creative` (may reduce loop prevention effectiveness)

### Issue: Loop detection false positives

**Cause**: Legitimate responses triggering loop detection

**Solution**:
1. Check the specific conversation in logs
2. Adjust thresholds:
   ```bash
   LOOP_DETECTION_LENGTH_THRESHOLD=75
   LOOP_DETECTION_PATTERN_THRESHOLD=5
   ```
3. If persistent, temporarily disable: `LOOP_DETECTION_ENABLED=false`

### Issue: Personality seems lost

**Cause**: Minimal personality prompt might be too concise

**Solution**:
1. Review the minimal prompt in `SalesPersonalityService.generateMinimalPrompt()`
2. Adjust the 3-5 core guidelines to better match your brand
3. Increase post-processing tone adjustments in `ResponsePostProcessor`

### Issue: Context validation errors

**Cause**: Bot messages detected in conversation context

**Solution**:
1. This is a **critical error** - investigate immediately
2. Check conversation state management in `ConversationStateService`
3. Review logs to identify how bot messages entered context
4. Fix the root cause before disabling validation

### Issue: Fallback responses too frequent

**Cause**: Knowledge base doesn't cover user questions

**Solution**:
1. Review fallback logs to identify common gaps
2. Add missing content to knowledge base
3. Consider expanding knowledge base scope

---

## Monitoring and Observability

### Key Metrics to Track

1. **Loop Detection Events**
   - Metric: `LoopDetectionTriggered`
   - Alert threshold: > 5 per hour
   - Action: Review conversation logs

2. **Response Length Trends**
   - Metric: `AverageResponseLength`
   - Alert threshold: > 800 characters
   - Action: Check for verbose responses

3. **Context Validation Errors**
   - Metric: `ContextValidationErrors`
   - Alert threshold: > 0
   - Action: Immediate investigation required

4. **Fallback Response Rate**
   - Metric: `FallbackResponseRate`
   - Alert threshold: > 20%
   - Action: Enrich knowledge base

### CloudWatch Logs

**Search for loop detection events**:
```
fields @timestamp, @message
| filter @message like /Loop detected/
| sort @timestamp desc
```

**Search for context validation errors**:
```
fields @timestamp, @message
| filter @message like /ValidationError.*context/
| sort @timestamp desc
```

**Track response lengths**:
```
fields @timestamp, responseLength
| filter @message like /RAG response generated/
| stats avg(responseLength), max(responseLength) by bin(5m)
```

---

## Rollback Plan

If you need to rollback to the previous behavior:

### Quick Rollback (Configuration Only)

```bash
# In .env file
RAG_POST_PROCESSING_ENABLED=disabled
LOOP_DETECTION_ENABLED=false
RAG_STRICT_CONTEXT_VALIDATION=false
BEDROCK_RESPONSE_STYLE=creative
RAG_USE_MINIMAL_PERSONALITY=false
```

Then redeploy:
```bash
npm run deploy
```

### Full Rollback (Code)

1. Checkout previous version:
   ```bash
   git checkout <previous-commit-hash>
   ```

2. Redeploy:
   ```bash
   npm run build
   npm run deploy
   ```

**Note**: Full rollback will restore loop-prone behavior. Only use if absolutely necessary.

---

## Testing Checklist

Before considering migration complete, verify:

- [ ] Multi-turn conversations work without loops
- [ ] Responses stay concise (< 1000 chars typically)
- [ ] No pattern repetition in conversations
- [ ] Personality is still present in responses
- [ ] Fallback responses are brief and helpful
- [ ] Loop detection metrics are exposed in health endpoint
- [ ] Context validation prevents bot messages in context
- [ ] Knowledge base queries use strict mode
- [ ] Post-processing applies personality correctly
- [ ] CloudWatch logs show expected behavior

---

## Support

If you encounter issues during migration:

1. Check the troubleshooting section above
2. Review CloudWatch logs for specific errors
3. Run the integration test suite
4. Check the health endpoint for system status

For persistent issues, review the design document at `.kiro/specs/rag-loop-prevention/design.md` for detailed technical information.

---

## Summary

The RAG loop prevention system is a significant improvement that:

✅ Eliminates infinite loops  
✅ Reduces response verbosity  
✅ Improves response quality  
✅ Adds comprehensive monitoring  
✅ Maintains backward compatibility  

**Migration is straightforward** - add configuration variables, test, and deploy. The system will automatically prevent loops while maintaining conversation quality.
