import { logger } from '../utils/logger';
import { config } from '../config';

/**
 * Health Monitoring Service
 * Monitors the health of various system components
 */

export interface HealthStatus {
  service: string;
  status: 'healthy' | 'degraded' | 'unhealthy';
  lastChecked: Date;
  responseTime?: number;
  error?: string;
  details?: Record<string, any>;
}

export interface SystemHealth {
  overall: 'healthy' | 'degraded' | 'unhealthy';
  services: HealthStatus[];
  timestamp: Date;
}

export class HealthMonitorService {
  private healthChecks: Map<string, () => Promise<HealthStatus>> = new Map();
  private lastHealthCheck: SystemHealth | null = null;
  private healthCheckInterval: NodeJS.Timeout | null = null;

  constructor() {
    this.registerHealthChecks();
  }

  /**
   * Register all health check functions
   */
  private registerHealthChecks(): void {
    // RAG Service Health Check
    this.healthChecks.set('bedrock-rag', async () => {
      const startTime = Date.now();
      
      try {
        const { bedrockRAGService } = await import('./bedrock-rag');
        const healthStatus = await bedrockRAGService.getHealthStatus();
        const responseTime = Date.now() - startTime;

        return {
          service: 'bedrock-rag',
          status: healthStatus.status,
          lastChecked: new Date(),
          responseTime,
          details: {
            modelId: healthStatus.modelId,
            knowledgeBaseId: healthStatus.knowledgeBaseId,
            region: healthStatus.region
          }
        };
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        return {
          service: 'bedrock-rag',
          status: 'unhealthy',
          lastChecked: new Date(),
          responseTime: Date.now() - startTime,
          error: errorMessage
        };
      }
    });

    // WhatsApp Service Health Check
    this.healthChecks.set('whatsapp-api', async () => {
      const startTime = Date.now();
      
      try {
        const { whatsappService } = await import('./whatsapp');
        const isValid = await whatsappService.validateAccessToken();
        const responseTime = Date.now() - startTime;

        return {
          service: 'whatsapp-api',
          status: isValid ? 'healthy' : 'unhealthy',
          lastChecked: new Date(),
          responseTime,
          details: {
            phoneNumberId: config.whatsapp.phoneNumberId
          },
          ...(isValid ? {} : { error: 'Invalid access token' })
        };
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        return {
          service: 'whatsapp-api',
          status: 'unhealthy',
          lastChecked: new Date(),
          responseTime: Date.now() - startTime,
          error: errorMessage
        };
      }
    });

    // DynamoDB Health Check
    this.healthChecks.set('dynamodb', async () => {
      const startTime = Date.now();
      
      try {
        const { conversationStateService } = await import('./conversation-state');
        
        // Try to get a non-existent conversation state (should return null without error)
        await conversationStateService.getConversationState('health-check-test');
        const responseTime = Date.now() - startTime;

        return {
          service: 'dynamodb',
          status: 'healthy',
          lastChecked: new Date(),
          responseTime,
          details: {
            conversationsTable: config.dynamodb.conversationsTable
          }
        };
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        return {
          service: 'dynamodb',
          status: 'unhealthy',
          lastChecked: new Date(),
          responseTime: Date.now() - startTime,
          error: errorMessage
        };
      }
    });

    // SNS Notification Health Check
    this.healthChecks.set('sns-notifications', async () => {
      const startTime = Date.now();
      
      try {
        const { notificationService } = await import('./notification-service');
        
        // Test SNS connectivity (without sending actual notification)
        const stats = notificationService.getNotificationStats();
        const responseTime = Date.now() - startTime;

        return {
          service: 'sns-notifications',
          status: 'healthy',
          lastChecked: new Date(),
          responseTime,
          details: {
            topicArn: stats.topicArn,
            region: stats.region,
            businessName: stats.businessName
          }
        };
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        return {
          service: 'sns-notifications',
          status: 'unhealthy',
          lastChecked: new Date(),
          responseTime: Date.now() - startTime,
          error: errorMessage
        };
      }
    });

    // Configuration Health Check
    this.healthChecks.set('configuration', async () => {
      const startTime = Date.now();
      
      try {
        // Check if all required configuration is present
        const requiredConfigs = [
          config.businessName,
          config.whatsapp.accessToken,
          config.whatsapp.phoneNumberId,
          config.bedrock.modelId,
          config.bedrock.knowledgeBaseId,
          config.sns.agentEmail
        ];

        const missingConfigs = requiredConfigs.filter(conf => !conf);
        const isHealthy = missingConfigs.length === 0;

        return {
          service: 'configuration',
          status: isHealthy ? 'healthy' : 'unhealthy',
          lastChecked: new Date(),
          responseTime: Date.now() - startTime,
          details: {
            businessName: config.businessName,
            region: config.bedrock.region
          },
          ...(isHealthy ? {} : { error: `Missing configurations: ${missingConfigs.length}` })
        };
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        return {
          service: 'configuration',
          status: 'unhealthy',
          lastChecked: new Date(),
          responseTime: Date.now() - startTime,
          error: errorMessage
        };
      }
    });

    logger.info('Health checks registered', {
      services: Array.from(this.healthChecks.keys())
    });
  }

  /**
   * Run all health checks
   */
  async runHealthChecks(): Promise<SystemHealth> {
    logger.info('Running system health checks');
    
    const healthPromises = Array.from(this.healthChecks.entries()).map(
      async ([serviceName, healthCheck]) => {
        try {
          return await healthCheck();
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';
          logger.error(`Health check failed for ${serviceName}`, { error: errorMessage });
          
          return {
            service: serviceName,
            status: 'unhealthy' as const,
            lastChecked: new Date(),
            error: errorMessage
          };
        }
      }
    );

    const services = await Promise.all(healthPromises);
    
    // Determine overall health
    const overall = this.calculateOverallHealth(services);
    
    const systemHealth: SystemHealth = {
      overall,
      services,
      timestamp: new Date()
    };

    this.lastHealthCheck = systemHealth;

    logger.info('Health check completed', {
      overall,
      healthyServices: services.filter(s => s.status === 'healthy').length,
      totalServices: services.length
    });

    return systemHealth;
  }

  /**
   * Calculate overall system health based on individual services
   */
  private calculateOverallHealth(services: HealthStatus[]): 'healthy' | 'degraded' | 'unhealthy' {
    const healthyCount = services.filter(s => s.status === 'healthy').length;
    const degradedCount = services.filter(s => s.status === 'degraded').length;
    const unhealthyCount = services.filter(s => s.status === 'unhealthy').length;

    // If all services are healthy
    if (healthyCount === services.length) {
      return 'healthy';
    }

    // If critical services are unhealthy
    const criticalServices = ['bedrock-rag', 'whatsapp-api', 'configuration', 'sns-notifications'];
    const unhealthyCritical = services.filter(s => 
      criticalServices.includes(s.service) && s.status === 'unhealthy'
    );

    if (unhealthyCritical.length > 0) {
      return 'unhealthy';
    }

    // If some services are degraded or unhealthy but not critical
    if (degradedCount > 0 || unhealthyCount > 0) {
      return 'degraded';
    }

    return 'healthy';
  }

  /**
   * Get the last health check result
   */
  getLastHealthCheck(): SystemHealth | null {
    return this.lastHealthCheck;
  }

  /**
   * Start periodic health monitoring
   */
  startPeriodicHealthChecks(intervalMinutes: number = 5): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }

    const intervalMs = intervalMinutes * 60 * 1000;
    
    this.healthCheckInterval = setInterval(async () => {
      try {
        await this.runHealthChecks();
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        logger.error('Periodic health check failed', { error: errorMessage });
      }
    }, intervalMs);

    logger.info('Periodic health checks started', { intervalMinutes });

    // Run initial health check
    this.runHealthChecks().catch(error => {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Initial health check failed', { error: errorMessage });
    });
  }

  /**
   * Stop periodic health monitoring
   */
  stopPeriodicHealthChecks(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
      logger.info('Periodic health checks stopped');
    }
  }

  /**
   * Get health check for a specific service
   */
  async getServiceHealth(serviceName: string): Promise<HealthStatus | null> {
    const healthCheck = this.healthChecks.get(serviceName);
    if (!healthCheck) {
      return null;
    }

    try {
      return await healthCheck();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      return {
        service: serviceName,
        status: 'unhealthy',
        lastChecked: new Date(),
        error: errorMessage
      };
    }
  }

  /**
   * Get health summary for monitoring dashboards
   */
  getHealthSummary(): {
    status: string;
    uptime: number;
    services: { [key: string]: string };
    lastCheck: Date | null;
    loopDetection?: {
      activeConversations: number;
      totalLoopsDetected: number;
      conversationsWithWarnings: number;
      averageResponseLength: number;
    };
  } {
    const lastCheck = this.lastHealthCheck;
    
    // Get loop detection metrics (always available)
    const loopMetrics = this.getLoopDetectionMetrics();
    
    if (!lastCheck) {
      return {
        status: 'unknown',
        uptime: 0,
        services: {},
        lastCheck: null,
        loopDetection: loopMetrics
      };
    }

    const services: { [key: string]: string } = {};
    lastCheck.services.forEach(service => {
      services[service.service] = service.status;
    });

    return {
      status: lastCheck.overall,
      uptime: process.uptime(),
      services,
      lastCheck: lastCheck.timestamp,
      loopDetection: loopMetrics
    };
  }

  /**
   * Get loop detection metrics for health monitoring
   */
  private getLoopDetectionMetrics(): {
    activeConversations: number;
    totalLoopsDetected: number;
    conversationsWithWarnings: number;
    averageResponseLength: number;
  } {
    try {
      const { LoopDetectionService } = require('./loop-detection');
      const allMetrics = LoopDetectionService.getAllMetrics();

      let totalLoopsDetected = 0;
      let conversationsWithWarnings = 0;
      let totalResponseLength = 0;
      let totalResponses = 0;

      allMetrics.forEach((metrics: any) => {
        // Count conversations with high growth rate as potential loops
        if (metrics.lengthGrowthRate > 50) {
          totalLoopsDetected++;
        }

        // Count conversations with warnings (growth rate > 30%)
        if (metrics.lengthGrowthRate > 30) {
          conversationsWithWarnings++;
        }

        // Calculate average response length across all conversations
        totalResponseLength += metrics.averageLength * metrics.responseLengths.length;
        totalResponses += metrics.responseLengths.length;
      });

      const averageResponseLength = totalResponses > 0 
        ? Math.round(totalResponseLength / totalResponses)
        : 0;

      return {
        activeConversations: allMetrics.size,
        totalLoopsDetected,
        conversationsWithWarnings,
        averageResponseLength
      };
    } catch (error) {
      logger.error('Failed to get loop detection metrics', { error });
      return {
        activeConversations: 0,
        totalLoopsDetected: 0,
        conversationsWithWarnings: 0,
        averageResponseLength: 0
      };
    }
  }

  /**
   * Publish loop detection metrics to CloudWatch
   */
  async publishLoopDetectionMetrics(): Promise<void> {
    try {
      const { CloudWatchClient, PutMetricDataCommand, StandardUnit } = await import('@aws-sdk/client-cloudwatch');
      const { config } = await import('../config');
      
      const cloudwatch = new CloudWatchClient({ region: config.bedrock.region });
      const loopMetrics = this.getLoopDetectionMetrics();

      const metricData = [
        {
          MetricName: 'ActiveConversations',
          Value: loopMetrics.activeConversations,
          Unit: StandardUnit.Count,
          Timestamp: new Date()
        },
        {
          MetricName: 'LoopsDetected',
          Value: loopMetrics.totalLoopsDetected,
          Unit: StandardUnit.Count,
          Timestamp: new Date()
        },
        {
          MetricName: 'ConversationsWithWarnings',
          Value: loopMetrics.conversationsWithWarnings,
          Unit: StandardUnit.Count,
          Timestamp: new Date()
        },
        {
          MetricName: 'AverageResponseLength',
          Value: loopMetrics.averageResponseLength,
          Unit: StandardUnit.None,
          Timestamp: new Date()
        }
      ];

      const command = new PutMetricDataCommand({
        Namespace: 'WhatsApp/RAG/LoopDetection',
        MetricData: metricData
      });

      await cloudwatch.send(command);

      logger.info('Loop detection metrics published to CloudWatch', {
        metrics: loopMetrics
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Failed to publish loop detection metrics to CloudWatch', { 
        error: errorMessage 
      });
    }
  }
}

// Export singleton instance
export const healthMonitorService = new HealthMonitorService();