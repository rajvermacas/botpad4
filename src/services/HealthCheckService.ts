import { PollingService } from './PollingService';
import { ConversationTracker } from './ConversationTracker';

/**
 * HealthCheckService - Provides health status for polling system
 */
export class HealthCheckService {
  private pollingService: PollingService;
  private conversationTracker: ConversationTracker;

  constructor(pollingService: PollingService, conversationTracker: ConversationTracker) {
    this.pollingService = pollingService;
    this.conversationTracker = conversationTracker;
  }

  /**
   * Get comprehensive health status
   */
  public getHealthStatus(): {
    status: 'healthy' | 'warning' | 'unhealthy';
    timestamp: string;
    services: {
      polling: {
        isRunning: boolean;
        retryCount: number;
        lastResponse: any;
        status: 'healthy' | 'warning' | 'unhealthy';
      };
      conversations: {
        total: number;
        active: number;
        inactive: number;
        status: 'healthy' | 'warning' | 'unhealthy';
      };
    };
    uptime: number;
  } {
    const pollingStatus = this.pollingService.getStatus();
    const conversationStats = this.conversationTracker.getStats();

    // Determine polling service health
    const pollingHealth = this.getPollingHealth(pollingStatus);

    // Determine conversation tracker health
    const conversationHealth = this.getConversationHealth(conversationStats);

    // Overall system health
    const overallStatus = this.getOverallHealth(pollingHealth, conversationHealth);

    return {
      status: overallStatus,
      timestamp: new Date().toISOString(),
      services: {
        polling: {
          isRunning: pollingStatus.isRunning,
          retryCount: pollingStatus.retryCount,
          lastResponse: pollingStatus.lastResponse,
          status: pollingHealth
        },
        conversations: {
          total: conversationStats.total,
          active: conversationStats.active,
          inactive: conversationStats.inactive,
          status: conversationHealth
        }
      },
      uptime: process.uptime()
    };
  }

  /**
   * Get simple health status for monitoring
   */
  public getSimpleHealthStatus(): { status: string; message: string } {
    const health = this.getHealthStatus();

    const messages = {
      healthy: 'All systems operational',
      warning: 'Some issues detected but system is functional',
      unhealthy: 'Critical issues detected'
    };

    return {
      status: health.status,
      message: messages[health.status]
    };
  }

  /**
   * Determine polling service health
   */
  private getPollingHealth(pollingStatus: any): 'healthy' | 'warning' | 'unhealthy' {
    if (!pollingStatus.isRunning) {
      return 'unhealthy';
    }

    if (pollingStatus.retryCount > 0) {
      return 'warning';
    }

    if (!pollingStatus.lastResponse) {
      return 'warning';
    }

    return 'healthy';
  }

  /**
   * Determine conversation tracker health
   */
  private getConversationHealth(stats: any): 'healthy' | 'warning' | 'unhealthy' {
    // For now, conversation tracker is always healthy if it's responding
    // Could add more sophisticated checks based on memory usage, etc.
    return 'healthy';
  }

  /**
   * Determine overall system health
   */
  private getOverallHealth(
    pollingHealth: 'healthy' | 'warning' | 'unhealthy',
    conversationHealth: 'healthy' | 'warning' | 'unhealthy'
  ): 'healthy' | 'warning' | 'unhealthy' {
    if (pollingHealth === 'unhealthy' || conversationHealth === 'unhealthy') {
      return 'unhealthy';
    }

    if (pollingHealth === 'warning' || conversationHealth === 'warning') {
      return 'warning';
    }

    return 'healthy';
  }

  /**
   * Get detailed diagnostics
   */
  public getDiagnostics(): {
    polling: {
      isRunning: boolean;
      retryCount: number;
      hasRecentData: boolean;
      lastResponseTime?: string;
    };
    conversations: {
      totalConversations: number;
      activeConversations: number;
      memoryUsage: NodeJS.MemoryUsage;
    };
    system: {
      uptime: number;
      platform: string;
      nodeVersion: string;
      memoryUsage: NodeJS.MemoryUsage;
    };
  } {
    const pollingStatus = this.pollingService.getStatus();
    const conversationStats = this.conversationTracker.getStats();

    return {
      polling: {
        isRunning: pollingStatus.isRunning,
        retryCount: pollingStatus.retryCount,
        hasRecentData: !!pollingStatus.lastResponse,
        lastResponseTime: pollingStatus.lastResponse ? new Date().toISOString() : undefined
      },
      conversations: {
        totalConversations: conversationStats.total,
        activeConversations: conversationStats.active,
        memoryUsage: process.memoryUsage()
      },
      system: {
        uptime: process.uptime(),
        platform: process.platform,
        nodeVersion: process.version,
        memoryUsage: process.memoryUsage()
      }
    };
  }
}