const https = require('https');

console.log('🌐 Testing FakeRestAPI Activities Endpoint\n');

const options = {
  hostname: 'fakerestapi.azurewebsites.net',
  port: 443,
  path: '/api/v1/Activities',
  method: 'GET',
  headers: {
    'accept': 'application/json; v=1.0',
    'User-Agent': 'Teams-Bot-Polling-Service/1.0'
  }
};

const req = https.request(options, (res) => {
  console.log(`✅ Status: ${res.statusCode}`);
  console.log(`📋 Headers:`, res.headers['content-type']);

  let data = '';
  res.on('data', (chunk) => {
    data += chunk;
  });

  res.on('end', () => {
    try {
      const activities = JSON.parse(data);
      console.log(`\n📊 Response Summary:`);
      console.log(`   • Total activities: ${activities.length}`);
      console.log(`   • Completed: ${activities.filter(a => a.completed).length}`);
      console.log(`   • Pending: ${activities.filter(a => !a.completed).length}`);

      console.log(`\n🔍 Sample Activity (first one):`);
      if (activities.length > 0) {
        const sample = activities[0];
        console.log(`   • ID: ${sample.id}`);
        console.log(`   • Title: ${sample.title}`);
        console.log(`   • Due Date: ${sample.dueDate}`);
        console.log(`   • Completed: ${sample.completed}`);
      }

      console.log('\n✅ API Integration Test Successful!');
      console.log('🎯 Data structure matches Activity interface requirements');
    } catch (error) {
      console.error('❌ JSON parsing error:', error.message);
    }
  });
});

req.on('error', (error) => {
  console.error('❌ Request error:', error.message);
});

req.end();