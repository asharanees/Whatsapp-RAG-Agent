/**
 * Conversation Closing Service
 * 
 * Detects closing signals in user messages and generates appropriate closing responses.
 * Also handles inactivity detection for conversations.
 * Requirements: 1.1, 1.2, 2.1, 2.2, 2.3, 2.4, 2.5, 4.1, 4.2
 */

import { config } from '../config';

export type ClosingType = 'thanks' | 'goodbye' | 'complete';

/**
 * Regex patterns for detecting different types of closing signals
 */
const CLOSING_PATTERNS = {
  thanks: /\b(thanks?|thank you|thx|ty|appreciate|grateful)\b/i,
  goodbye: /\b(bye|goodbye|see you|talk later|take care|cheers)\b/i,
  complete: /\b(that(?:'?s| is) (?:all|it|everything)|all set|done|perfect)\b/i
};

/**
 * Detects if a message contains a closing signal
 * 
 * @param message - The user message to check
 * @returns true if the message contains a closing signal, false otherwise
 */
export function isClosingSignal(message: string): boolean {
  if (!message || typeof message !== 'string') {
    return false;
  }

  const normalizedMessage = message.trim().toLowerCase();
  
  // Check if message matches any closing pattern
  return Object.values(CLOSING_PATTERNS).some(pattern => pattern.test(normalizedMessage));
}

/**
 * Determines the type of closing signal in a message
 * 
 * @param message - The user message to analyze
 * @returns The type of closing signal, or null if no closing signal detected
 */
export function getClosingType(message: string): ClosingType | null {
  if (!message || typeof message !== 'string') {
    return null;
  }

  const normalizedMessage = message.trim().toLowerCase();

  // Check patterns in priority order: thanks > goodbye > complete
  if (CLOSING_PATTERNS.thanks.test(normalizedMessage)) {
    return 'thanks';
  }
  
  if (CLOSING_PATTERNS.goodbye.test(normalizedMessage)) {
    return 'goodbye';
  }
  
  if (CLOSING_PATTERNS.complete.test(normalizedMessage)) {
    return 'complete';
  }

  return null;
}

/**
 * Generates an appropriate closing message based on context
 * 
 * Requirements:
 * - 2.1: Include thank you
 * - 2.2: Personalize with customer name if available
 * - 2.3: Keep under 100 characters
 * - 2.4: Acknowledge callback/appointment if scheduled
 * - 2.5: No conversion prompts or questions
 * 
 * @param customerName - Optional customer name for personalization
 * @param hadCallback - Whether a callback was scheduled
 * @param hadAppointment - Whether an appointment was scheduled
 * @returns A closing message under 100 characters
 */
export function generateClosingMessage(
  customerName?: string,
  hadCallback?: boolean,
  hadAppointment?: boolean
): string {
  // Priority: appointment > callback > basic
  if (hadAppointment) {
    if (customerName) {
      return `Thank you, ${customerName}! Looking forward to your appointment. 👋`;
    }
    return "Thank you! Looking forward to your appointment. 👋";
  }

  if (hadCallback) {
    if (customerName) {
      return `Thank you, ${customerName}! We'll call you soon. 👋`;
    }
    return "Thank you! We'll call you soon. 👋";
  }

  // Basic closing message
  if (customerName) {
    return `Thank you, ${customerName}! Feel free to reach out anytime. 👋`;
  }
  return "Thank you! Feel free to reach out anytime. 👋";
}

/**
 * Gets the inactivity threshold in hours from configuration
 * 
 * @returns The number of hours after which a conversation is considered inactive
 */
export function getInactivityHours(): number {
  return config.conversationClosing.inactivityHours;
}

/**
 * Checks if a conversation is inactive based on the last user message time
 * 
 * Requirements:
 * - 4.1: Mark conversation as inactive after 24 hours (or configured threshold)
 * - 4.2: Calculate time since last user message
 * 
 * @param lastUserMessageAt - The timestamp of the last user message
 * @returns true if the conversation is inactive, false otherwise
 */
export function isInactive(lastUserMessageAt: Date | undefined): boolean {
  // If no last message timestamp, consider it active (new conversation)
  if (!lastUserMessageAt) {
    return false;
  }

  const now = new Date();
  const lastMessageTime = new Date(lastUserMessageAt);
  
  // Calculate hours since last message
  const hoursSinceLastMessage = (now.getTime() - lastMessageTime.getTime()) / (1000 * 60 * 60);
  
  const inactivityThreshold = getInactivityHours();
  
  return hoursSinceLastMessage >= inactivityThreshold;
}
