import { config } from '../config';

/**
 * Utility functions for generating business-specific resource names
 * This ensures all AWS resources are unique per business deployment
 */

/**
 * Generate a business-specific resource name
 */
export function getResourceName(resourceType: string, suffix?: string): string {
  const businessName = config.businessName.toLowerCase().replace(/[^a-z0-9-]/g, '-');
  const parts = [businessName, 'whatsapp', resourceType];
  
  if (suffix) {
    parts.push(suffix);
  }
  
  return parts.join('-');
}

/**
 * Generate DynamoDB table names
 */
export const getTableNames = () => ({
  conversations: getResourceName('conversations')
});

/**
 * Generate SNS topic name
 */
export function getSNSTopicName(): string {
  return getResourceName('notifications');
}

/**
 * Generate Lambda function names
 */
export function getLambdaFunctionName(functionType: string): string {
  return getResourceName('lambda', functionType);
}

/**
 * Generate API Gateway name
 */
export function getAPIGatewayName(): string {
  return getResourceName('api');
}

/**
 * Validate business name format
 */
export function validateBusinessName(businessName: string): { isValid: boolean; error?: string } {
  if (!businessName) {
    return { isValid: false, error: 'Business name is required' };
  }
  
  if (businessName.length < 3) {
    return { isValid: false, error: 'Business name must be at least 3 characters long' };
  }
  
  if (businessName.length > 50) {
    return { isValid: false, error: 'Business name must be less than 50 characters long' };
  }
  
  // Check for valid characters (letters, numbers, hyphens)
  if (!/^[a-zA-Z0-9-]+$/.test(businessName)) {
    return { isValid: false, error: 'Business name can only contain letters, numbers, and hyphens' };
  }
  
  // Cannot start or end with hyphen
  if (businessName.startsWith('-') || businessName.endsWith('-')) {
    return { isValid: false, error: 'Business name cannot start or end with a hyphen' };
  }
  
  return { isValid: true };
}

/**
 * Get all resource names for a business
 */
export function getAllResourceNames() {
  return {
    businessName: config.businessName,
    tables: getTableNames(),
    snsTopicName: getSNSTopicName(),
    apiGatewayName: getAPIGatewayName(),
    lambdaFunctions: {
      webhook: getLambdaFunctionName('webhook'),
      processor: getLambdaFunctionName('processor')
    }
  };
}