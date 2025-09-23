const { formatActivitiesAsMarkdown } = require('../lib/src/utils/messageFormatter');

// Test data matching the API response structure
const testActivities = [
  {
    id: 1,
    title: "Activity 1",
    dueDate: "2025-09-23T00:58:17.4430083+00:00",
    completed: false
  },
  {
    id: 2,
    title: "Activity 2",
    dueDate: "2025-09-23T01:58:17.4430102+00:00",
    completed: true
  },
  {
    id: 3,
    title: "Activity 3",
    dueDate: "2025-09-23T02:58:17.4430105+00:00",
    completed: false
  }
];

console.log('🔄 Testing Table Formatting...\n');

// Test markdown formatting
console.log('📝 Markdown Format:');
console.log('===================');
const markdownResult = formatActivitiesAsMarkdown(testActivities);
console.log(markdownResult);

console.log('\n✅ Table formatting test completed successfully!');