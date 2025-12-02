# RAG Loop Prevention - Quick Start Guide

## 🚀 5-Minute Setup

### 1. Add Configuration (Optional)

The system works with sensible defaults. To customize, add to your `.env` file:

```bash
# Optional - only add if you want to override defaults
RAG_POST_PROCESSING_ENABLED=enabled
RAG_MAX_RESPONSE_LENGTH=1000
LOOP_DETECTION_ENABLED=true
BEDROCK_RESPONSE_STYLE=strict
```

### 2. Deploy

```bash
npm run build
npm run deploy
```

### 3. Test

```bash
# Test RAG loop prevention
node scripts/test-rag-loop-integration.js

# Test loop detection
node scripts/test-loop-detection-service.js

# Test context validation
node scripts/test-context-validation.js
```

### 4. Monitor

Check the health endpoint:
```bash
curl https://your-api-gateway-url/health
```

Look for:
```json
{
  "loopDetection": {
    "enabled": true,
    "loopsDetected": 0
  }
}
```

---

## ✅ What You Get

### Automatic Loop Prevention
- ✅ Minimal prompt template (no `$search_results$`)
- ✅ Strict response mode (prioritizes knowledge base)
- ✅ Context filtering (only user messages, max 3)
- ✅ Post-processing for personality
- ✅ Real-time loop detection
- ✅ Brief fallback responses

### No Code Changes Required
The system works automatically with your existing code. All improvements are in:
- `src/services/bedrock-rag.ts` - RAG service
- `src/services/response-post-processor.ts` - Post-processing
- `src/services/loop-detection.ts` - Loop monitoring
- `src/services/sales-personality.ts` - Minimal personality

---

## 📊 Key Metrics

Monitor these in CloudWatch:

| Metric | Good | Warning | Action |
|--------|------|---------|--------|
| Loops Detected | 0 | > 0 | Review conversation logs |
| Avg Response Length | < 800 | > 1000 | Check knowledge base |
| Fallback Rate | < 10% | > 20% | Enrich knowledge base |
| Context Errors | 0 | > 0 | Critical - investigate immediately |

---

## 🔧 Common Adjustments

### Responses Too Short?
```bash
RAG_MAX_RESPONSE_LENGTH=1500
```

### Too Many Loop Warnings?
```bash
LOOP_DETECTION_LENGTH_THRESHOLD=75
LOOP_DETECTION_PATTERN_THRESHOLD=5
```

### Need More Context?
```bash
RAG_MAX_CONTEXT_MESSAGES=5
```

---

## 📚 Full Documentation

- **Configuration Details**: `RAG_LOOP_PREVENTION_CONFIG.md`
- **Migration Guide**: `RAG_LOOP_PREVENTION_MIGRATION.md`
- **Environment Variables**: `.env.example`
- **Design Document**: `.kiro/specs/rag-loop-prevention/design.md`

---

## 🆘 Troubleshooting

### Issue: Loop detection false positives
**Solution**: Increase thresholds
```bash
LOOP_DETECTION_LENGTH_THRESHOLD=75
LOOP_DETECTION_PATTERN_THRESHOLD=5
```

### Issue: Responses too generic
**Solution**: Enrich knowledge base first, then try:
```bash
RAG_MAX_RESPONSE_LENGTH=1500
```

### Issue: Context validation errors
**Solution**: This is critical - investigate immediately. Check:
1. Conversation state management
2. Message filtering logic
3. CloudWatch logs for details

**Never disable** `RAG_STRICT_CONTEXT_VALIDATION` to "fix" this.

---

## ✨ Best Practices

1. **Start with defaults** - They work for 90% of use cases
2. **Monitor first** - Collect data before adjusting
3. **Change one thing** - Adjust one variable at a time
4. **Test thoroughly** - Use staging before production
5. **Keep safety on** - Never disable loop detection or context validation

---

## 🎯 Success Criteria

Your system is working correctly when:

- ✅ Multi-turn conversations stay concise
- ✅ No pattern repetition in responses
- ✅ Response lengths stable (not growing)
- ✅ Loop detection metrics show 0 loops
- ✅ Context validation shows 0 errors
- ✅ Personality is present but not dominating
- ✅ Fallback rate < 10%

---

## 🚀 Next Steps

1. Deploy the system
2. Test with real conversations
3. Monitor metrics for 1 week
4. Adjust configuration if needed
5. Set up CloudWatch alarms

**That's it!** The system handles loop prevention automatically.

---

## 📞 Support

If you encounter issues:
1. Check `RAG_LOOP_PREVENTION_CONFIG.md` for configuration help
2. Review `RAG_LOOP_PREVENTION_MIGRATION.md` for troubleshooting
3. Run integration tests to verify behavior
4. Check CloudWatch logs for specific errors

The system is designed to work out-of-the-box with minimal configuration. Most users won't need to adjust anything.
