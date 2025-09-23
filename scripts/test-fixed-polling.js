const { PollingService } = require('../lib/services/PollingService');

console.log('🧪 Testing Fixed PollingService\n');

// Create a polling service instance
const pollingService = new PollingService('https://fakerestapi.azurewebsites.net/api/v1/Activities', 5000);

// Set up event listeners
pollingService.on('data', (pollingResponse) => {
  console.log('✅ Data received successfully:', {
    success: pollingResponse.success,
    activitiesCount: pollingResponse.data.length,
    timestamp: pollingResponse.timestamp.toISOString(),
    firstActivity: pollingResponse.data[0] ? {
      id: pollingResponse.data[0].id,
      title: pollingResponse.data[0].title,
      completed: pollingResponse.data[0].completed
    } : null
  });
});

pollingService.on('dataChanged', (pollingResponse) => {
  console.log('🔄 Data change detected!');
});

pollingService.on('error', (pollingResponse) => {
  console.error('❌ Polling error:', pollingResponse.error);
  console.log('   Fallback data:', pollingResponse.data.length, 'activities');
});

// Start polling
console.log('🚀 Starting polling service...');
pollingService.start();

// Stop after 15 seconds
setTimeout(async () => {
  console.log('\n⏰ Test completed, shutting down...');
  await pollingService.shutdown();
  console.log('✅ Shutdown complete');
  process.exit(0);
}, 15000);

// Handle Ctrl+C
process.on('SIGINT', async () => {
  console.log('\n🛑 Interrupted, shutting down...');
  await pollingService.shutdown();
  process.exit(0);
});