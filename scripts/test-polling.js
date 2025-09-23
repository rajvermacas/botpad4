#!/usr/bin/env node

/**
 * Test script for PollingService with ActionHandler
 */

const fetch = require('node-fetch');

async function testPollingAPI() {
  console.log('Testing Polling API...\n');

  try {
    // Fetch activities
    const response = await fetch('https://fakerestapi.azurewebsites.net/api/v1/Activities');
    const data = await response.json();

    console.log(`Total activities fetched: ${data.length}`);

    // Filter pending activities
    const pendingActivities = data.filter(activity => !activity.completed);
    console.log(`Pending activities (completed=false): ${pendingActivities.length}`);

    // Display first 5 pending activities
    console.log('\nFirst 5 pending activities:');
    pendingActivities.slice(0, 5).forEach(activity => {
      console.log(`  ID: ${activity.id}, Title: ${activity.title}, Due: ${new Date(activity.dueDate).toLocaleDateString()}`);
    });

    // Simulate processing
    console.log('\n--- Simulating Action Processing ---');
    const processedIds = [1, 3, 5];
    console.log(`Processing activities: ${processedIds.join(', ')}`);

    // Show what would remain after processing
    const remainingActivities = pendingActivities.filter(a => !processedIds.includes(a.id));
    console.log(`Remaining pending activities after processing: ${remainingActivities.length}`);

  } catch (error) {
    console.error('Error testing API:', error);
  }
}

// Run the test
testPollingAPI();