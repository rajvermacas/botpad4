import { PollingService } from '../src/services/PollingService';
import { TodoItem, Activity } from '../src/types/api';

// Mock fetch globally
global.fetch = jest.fn();

describe('PollingService', () => {
  let pollingService: PollingService;
  const mockApiUrl = 'https://test-api.com/todos/1';
  const testInterval = 1000; // 1 second for testing

  beforeEach(() => {
    pollingService = new PollingService(mockApiUrl, testInterval);
    jest.clearAllMocks();
  });

  afterEach(() => {
    pollingService.stop();
  });

  describe('Constructor', () => {
    test('should initialize with default values', () => {
      const defaultService = new PollingService();
      const status = defaultService.getStatus();

      expect(status.isRunning).toBe(false);
      expect(status.lastResponse).toBe(null);
      expect(status.retryCount).toBe(0);
    });

    test('should initialize with custom values', () => {
      const customService = new PollingService('https://custom-url.com', 5000);
      const status = customService.getStatus();

      expect(status.isRunning).toBe(false);
      expect(status.lastResponse).toBe(null);
      expect(status.retryCount).toBe(0);
    });
  });

  describe('Start and Stop', () => {
    test('should start polling service', () => {
      const mockResponse: TodoItem = {
        userId: 1,
        id: 1,
        title: 'Test todo',
        completed: false
      };

      (fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockResponse)
      });

      pollingService.start();
      const status = pollingService.getStatus();

      expect(status.isRunning).toBe(true);
    });

    test('should stop polling service', () => {
      pollingService.start();
      pollingService.stop();

      const status = pollingService.getStatus();
      expect(status.isRunning).toBe(false);
    });

    test('should not start if already running', () => {
      const consoleSpy = jest.spyOn(console, 'log');

      pollingService.start();
      pollingService.start(); // Try to start again

      expect(consoleSpy).toHaveBeenCalledWith('PollingService: Already running');
    });
  });

  describe('Event Emission', () => {
    test('should emit data event on successful poll', (done) => {
      const mockResponse: TodoItem = {
        userId: 1,
        id: 1,
        title: 'Test todo',
        completed: false
      };

      (fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockResponse)
      });

      const expectedActivity: Activity = {
        id: mockResponse.id,
        title: mockResponse.title,
        completed: mockResponse.completed,
        dueDate: '1970-01-01T00:00:00.000Z'
      };

      pollingService.on('data', (pollingResponse) => {
        expect(pollingResponse.success).toBe(true);
        expect(pollingResponse.data).toEqual([expectedActivity]);
        done();
      });

      pollingService.start();
    });

    test('should emit error event on failed poll', (done) => {
      (fetch as jest.Mock).mockRejectedValue(new Error('Network error'));

      pollingService.on('error', (pollingResponse) => {
        expect(pollingResponse.success).toBe(false);
        expect(pollingResponse.error).toBe('Network error');
        done();
      });

      pollingService.start();
    });

    test('should emit dataChanged event when data changes', (done) => {
      const firstResponse: TodoItem = {
        userId: 1,
        id: 1,
        title: 'First todo',
        completed: false
      };

      const secondResponse: TodoItem = {
        userId: 1,
        id: 1,
        title: 'Updated todo',
        completed: true
      };

      let callCount = 0;
      (fetch as jest.Mock).mockImplementation(() => {
        callCount++;
        const response = callCount === 1 ? firstResponse : secondResponse;
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(response)
        });
      });

      let dataChangedCount = 0;
      pollingService.on('dataChanged', (_response, confirmDelivery) => {
        dataChangedCount++;
        confirmDelivery?.(true);

        if (dataChangedCount === 2) {
          // Both first data and changed data should trigger dataChanged
          pollingService.stop();
          done();
        }
      });

      pollingService.start();
    });
  });

  describe('Error Handling', () => {
    test('should handle HTTP errors', (done) => {
      (fetch as jest.Mock).mockResolvedValue({
        ok: false,
        status: 500
      });

      pollingService.on('error', (pollingResponse) => {
        expect(pollingResponse.success).toBe(false);
        expect(pollingResponse.error).toContain('HTTP error! status: 500');
        done();
      });

      pollingService.start();
    });

    test('should handle network errors', (done) => {
      (fetch as jest.Mock).mockRejectedValue(new Error('Network timeout'));

      pollingService.on('error', (pollingResponse) => {
        expect(pollingResponse.success).toBe(false);
        expect(pollingResponse.error).toBe('Network timeout');
        done();
      });

      pollingService.start();
    });
  });

  describe('Graceful Shutdown', () => {
    test('should shutdown gracefully', async () => {
      pollingService.start();

      await pollingService.shutdown();

      const status = pollingService.getStatus();
      expect(status.isRunning).toBe(false);
    });
  });
});
