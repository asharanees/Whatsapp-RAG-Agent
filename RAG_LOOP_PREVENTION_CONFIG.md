# RAG Loop Prevention - Configuration Reference

## Overview

This document provides detailed information about all configuration options for the RAG loop prevention system.

---

## Configuration Variables

### Response Post-Processing

#### `RAG_POST_PROCESSING_ENABLED`
- **Type**: String
- **Values**: `enabled`, `disabled`
- **Default**: `enabled`
- **Description**: Controls whether response post-processing is applied after RAG generation. Post-processing applies personality adjustments and removes conversion prompts.
- **Impact**: When disabled, responses will be raw RAG output without personality adjustments.
- **Recommendation**: Keep enabled for best results.

#### `RAG_MAX_RESPONSE_LENGTH`
- **Type**: Number
- **Values**: 100-5000
- **Default**: `1000`
- **Description**: Maximum allowed length for responses in characters. Responses exceeding this length will be truncated intelligently at sentence boundaries.
- **Impact**: Prevents response length explosion and keeps conversations concise.
- **Recommendation**: 
  - Use 1000 for most use cases
  - Increase to 1500-2000 for technical/detailed content
  - Decrease to 500-800 for very brief interactions

#### `RAG_REMOVE_CONVERSION_PROMPTS`
- **Type**: Boolean
- **Values**: `true`, `false`
- **Default**: `true`
- **Description**: Removes conversion-triggering phrases like "schedule", "book", "while I'm gathering" from RAG responses.
- **Impact**: Prevents responses from triggering additional RAG queries or creating false conversion opportunities.
- **Recommendation**: Keep true unless you explicitly want conversion prompts in RAG responses.

---

### Loop Detection

#### `LOOP_DETECTION_ENABLED`
- **Type**: Boolean
- **Values**: `true`, `false`
- **Default**: `true`
- **Description**: Enables real-time monitoring of conversation patterns to detect infinite loops.
- **Impact**: When enabled, tracks response lengths and patterns, automatically suggesting human handover when loops detected.
- **Recommendation**: Always keep enabled in production.

#### `LOOP_DETECTION_LENGTH_THRESHOLD`
- **Type**: Number
- **Values**: 20-100 (percentage)
- **Default**: `50`
- **Description**: Maximum allowed percentage increase in response length between consecutive messages. If exceeded, a warning is logged and loop detection is triggered.
- **Impact**: Lower values = more sensitive detection, higher values = more tolerance for length variation.
- **Recommendation**:
  - Use 50 for balanced detection
  - Use 30-40 for strict detection (may have false positives)
  - Use 60-75 for lenient detection (may miss some loops)

#### `LOOP_DETECTION_PATTERN_THRESHOLD`
- **Type**: Number
- **Values**: 2-10
- **Default**: `3`
- **Description**: Number of times the same response pattern must appear consecutively before flagging as a loop.
- **Impact**: Lower values = faster detection but more false positives, higher values = slower detection but fewer false positives.
- **Recommendation**:
  - Use 3 for most use cases
  - Use 2 for aggressive detection
  - Use 4-5 if getting false positives on legitimate repeated information

---

### Conversation Context

#### `RAG_MAX_CONTEXT_MESSAGES`
- **Type**: Number
- **Values**: 1-10
- **Default**: `3`
- **Description**: Maximum number of user messages to include in RAG context. Only the most recent N user messages are sent to Bedrock.
- **Impact**: Lower values = less context but faster processing, higher values = more context but potential for context pollution.
- **Recommendation**:
  - Use 3 for most use cases (good balance)
  - Use 5 for complex multi-turn conversations
  - Use 1-2 for simple Q&A scenarios

#### `RAG_STRICT_CONTEXT_VALIDATION`
- **Type**: Boolean
- **Values**: `true`, `false`
- **Default**: `true`
- **Description**: When enabled, throws a validation error if bot messages are detected in conversation context before sending to Bedrock.
- **Impact**: Prevents recursive self-feeding by ensuring only user messages enter RAG context.
- **Recommendation**: Always keep true. Disabling this defeats the purpose of loop prevention.
- **Warning**: Only disable for debugging. Never disable in production.

---

### Bedrock Configuration

#### `BEDROCK_RESPONSE_STYLE`
- **Type**: String
- **Values**: `strict`, `creative`
- **Default**: `strict`
- **Description**: Controls how Bedrock generates responses. Strict mode prioritizes knowledge base content and reduces hallucination. Creative mode allows more flexible generation.
- **Impact**: 
  - `strict`: Responses stay close to knowledge base, less hallucination, may be more rigid
  - `creative`: More natural responses, but higher risk of hallucination and loops
- **Recommendation**: Use strict for production. Only use creative if responses are too rigid and you've exhausted other options.

#### `RAG_USE_MINIMAL_PERSONALITY`
- **Type**: Boolean
- **Values**: `true`, `false`
- **Default**: `true`
- **Description**: When true, uses a concise personality prompt (<500 characters) for RAG integration. When false, uses the full personality prompt.
- **Impact**: Minimal personality prevents the prompt from dominating knowledge base content.
- **Recommendation**: Keep true. The full personality is applied via post-processing anyway.

---

## Configuration Profiles

### Conservative (Maximum Loop Prevention)
```bash
RAG_POST_PROCESSING_ENABLED=enabled
RAG_MAX_RESPONSE_LENGTH=800
RAG_REMOVE_CONVERSION_PROMPTS=true

LOOP_DETECTION_ENABLED=true
LOOP_DETECTION_LENGTH_THRESHOLD=30
LOOP_DETECTION_PATTERN_THRESHOLD=2

RAG_MAX_CONTEXT_MESSAGES=2
RAG_STRICT_CONTEXT_VALIDATION=true

BEDROCK_RESPONSE_STYLE=strict
RAG_USE_MINIMAL_PERSONALITY=true
```

**Use when**: You've experienced loops and want maximum protection.

### Balanced (Recommended Default)
```bash
RAG_POST_PROCESSING_ENABLED=enabled
RAG_MAX_RESPONSE_LENGTH=1000
RAG_REMOVE_CONVERSION_PROMPTS=true

LOOP_DETECTION_ENABLED=true
LOOP_DETECTION_LENGTH_THRESHOLD=50
LOOP_DETECTION_PATTERN_THRESHOLD=3

RAG_MAX_CONTEXT_MESSAGES=3
RAG_STRICT_CONTEXT_VALIDATION=true

BEDROCK_RESPONSE_STYLE=strict
RAG_USE_MINIMAL_PERSONALITY=true
```

**Use when**: Starting fresh or migrating from loop-prone system.

### Lenient (More Flexibility)
```bash
RAG_POST_PROCESSING_ENABLED=enabled
RAG_MAX_RESPONSE_LENGTH=1500
RAG_REMOVE_CONVERSION_PROMPTS=true

LOOP_DETECTION_ENABLED=true
LOOP_DETECTION_LENGTH_THRESHOLD=75
LOOP_DETECTION_PATTERN_THRESHOLD=5

RAG_MAX_CONTEXT_MESSAGES=5
RAG_STRICT_CONTEXT_VALIDATION=true

BEDROCK_RESPONSE_STYLE=strict
RAG_USE_MINIMAL_PERSONALITY=true
```

**Use when**: You need longer, more detailed responses and have a well-curated knowledge base.

---

## Environment-Specific Recommendations

### Development
```bash
LOOP_DETECTION_ENABLED=true
RAG_STRICT_CONTEXT_VALIDATION=true
LOG_LEVEL=DEBUG
```
- Keep loop detection enabled to catch issues early
- Enable debug logging for detailed insights

### Staging
```bash
# Use Balanced profile
LOOP_DETECTION_ENABLED=true
RAG_STRICT_CONTEXT_VALIDATION=true
LOG_LEVEL=INFO
```
- Test with production-like settings
- Monitor loop detection metrics closely

### Production
```bash
# Use Balanced or Conservative profile
LOOP_DETECTION_ENABLED=true
RAG_STRICT_CONTEXT_VALIDATION=true
LOG_LEVEL=INFO
```
- Never disable loop detection
- Never disable strict context validation
- Set up CloudWatch alarms for loop detection events

---

## Validation Rules

The system validates configuration at startup:

### Required Validations
- `RAG_MAX_RESPONSE_LENGTH` must be between 100 and 5000
- `LOOP_DETECTION_LENGTH_THRESHOLD` must be between 20 and 100
- `LOOP_DETECTION_PATTERN_THRESHOLD` must be between 2 and 10
- `RAG_MAX_CONTEXT_MESSAGES` must be between 1 and 10

### Warnings
- Warning if `RAG_STRICT_CONTEXT_VALIDATION=false` in production
- Warning if `LOOP_DETECTION_ENABLED=false` in production
- Warning if `BEDROCK_RESPONSE_STYLE=creative` (loop risk)

---

## Performance Impact

| Configuration | CPU Impact | Memory Impact | Latency Impact |
|---------------|------------|---------------|----------------|
| Post-Processing | Low (~5ms) | Minimal | +5-10ms |
| Loop Detection | Minimal | Low (in-memory cache) | +1-2ms |
| Context Validation | Minimal | None | +1ms |
| Strict Mode | None (Bedrock-side) | None | None |

**Total overhead**: ~10-15ms per request (negligible)

---

## Monitoring Configuration

### CloudWatch Metrics to Track

1. **LoopDetectionTriggered**
   - Dimension: ConversationId
   - Alert: > 5 per hour

2. **ContextValidationErrors**
   - Dimension: ErrorType
   - Alert: > 0 (critical)

3. **AverageResponseLength**
   - Dimension: None
   - Alert: > 1200 characters

4. **FallbackResponseRate**
   - Dimension: None
   - Alert: > 20%

### Log Patterns to Monitor

```
# Loop detection events
[WARN] Loop detected: length increase 75%

# Context validation errors
[ERROR] ValidationError: Bot messages detected in context

# Post-processing applied
[INFO] Post-processing applied: removed 3 conversion prompts

# Strict mode active
[INFO] RAG query with strict response style
```

---

## Troubleshooting by Configuration

### Problem: Too many loop detection false positives

**Check**:
```bash
LOOP_DETECTION_LENGTH_THRESHOLD=50  # Increase to 60-75
LOOP_DETECTION_PATTERN_THRESHOLD=3  # Increase to 4-5
```

### Problem: Responses too short

**Check**:
```bash
RAG_MAX_RESPONSE_LENGTH=1000  # Increase to 1500-2000
BEDROCK_RESPONSE_STYLE=strict  # Consider creative (not recommended)
```

### Problem: Personality not coming through

**Check**:
```bash
RAG_POST_PROCESSING_ENABLED=enabled  # Must be enabled
RAG_USE_MINIMAL_PERSONALITY=true     # Should be true
```
Then review `SalesPersonalityService.generateMinimalPrompt()` implementation.

### Problem: Context validation errors

**Check**:
```bash
RAG_STRICT_CONTEXT_VALIDATION=true  # Should be true
```
This is a **critical error** - investigate conversation state management, don't just disable validation.

---

## Best Practices

1. **Start with defaults**: Use the Balanced profile and adjust based on metrics
2. **Monitor before adjusting**: Collect at least 1 week of data before changing thresholds
3. **Change one thing at a time**: Adjust one variable, monitor, then adjust another
4. **Never disable safety features**: Keep `LOOP_DETECTION_ENABLED` and `RAG_STRICT_CONTEXT_VALIDATION` true
5. **Test configuration changes**: Use staging environment before production
6. **Document changes**: Keep a log of configuration changes and their impact

---

## Configuration Checklist

Before deploying to production:

- [ ] All required variables are set
- [ ] `LOOP_DETECTION_ENABLED=true`
- [ ] `RAG_STRICT_CONTEXT_VALIDATION=true`
- [ ] `BEDROCK_RESPONSE_STYLE=strict`
- [ ] CloudWatch alarms configured
- [ ] Tested multi-turn conversations
- [ ] Reviewed loop detection metrics
- [ ] Documented any deviations from defaults

---

## Support

For configuration assistance:
1. Review this document
2. Check `RAG_LOOP_PREVENTION_MIGRATION.md` for migration guidance
3. Review `.kiro/specs/rag-loop-prevention/design.md` for technical details
4. Test with `scripts/test-rag-loop-integration.js`
