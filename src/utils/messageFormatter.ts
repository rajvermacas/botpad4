import { Activity } from '../types/api';
import { MessageActivity } from '@microsoft/teams.api';

/**
 * Formats activity data into Microsoft Teams Adaptive Card table format
 */
export function formatActivitiesAsTable(activities: Activity[]): MessageActivity {
  console.log(`MessageFormatter: Formatting ${activities.length} activities as table`);

  // Limit the number of activities to prevent message overflow
  const maxActivities = 10;
  const displayActivities = activities.slice(0, maxActivities);
  const remainingActivities = activities.slice(maxActivities);
  const hasMore = remainingActivities.length > 0;

  // Create table rows
  const headerRow = {
    type: 'TableRow',
    cells: [
      { type: 'TableCell', items: [{ type: 'TextBlock', text: '**ID**', weight: 'Bolder' }] },
      { type: 'TableCell', items: [{ type: 'TextBlock', text: '**Title**', weight: 'Bolder' }] },
      { type: 'TableCell', items: [{ type: 'TextBlock', text: '**Due Date**', weight: 'Bolder' }] },
      { type: 'TableCell', items: [{ type: 'TextBlock', text: '**Actions**', weight: 'Bolder' }] }
    ]
  };

  const buildActivityRow = (activity: Activity) => ({
    type: 'TableRow',
    cells: [
      {
        type: 'TableCell',
        items: [{ type: 'TextBlock', text: activity.id.toString() }]
      },
      {
        type: 'TableCell',
        items: [{ type: 'TextBlock', text: activity.title, wrap: true }]
      },
      {
        type: 'TableCell',
        items: [{ type: 'TextBlock', text: formatDueDate(activity.dueDate), wrap: true }]
      },
      {
        type: 'TableCell',
        items: [
          {
            type: 'ActionSet',
            actions: [
              {
                type: 'Action.Submit',
                title: '✓ Approve',
                style: 'positive',
                data: {
                  action: 'approve',
                  activityId: activity.id
                }
              },
              {
                type: 'Action.Submit',
                title: '✗ Reject',
                style: 'destructive',
                data: {
                  action: 'reject',
                  activityId: activity.id
                }
              }
            ]
          }
        ]
      }
    ]
  });

  const tableRows = [headerRow, ...displayActivities.map(buildActivityRow)];

  // Create the Adaptive Card
  const card: any = {
    type: 'AdaptiveCard',
    version: '1.3',
    body: [
      {
        type: 'TextBlock',
        text: '🔔 **API Activities Update**',
        size: 'Medium',
        weight: 'Bolder'
      },
      {
        type: 'TextBlock',
        text: `Showing ${displayActivities.length} of ${activities.length} activities`,
        spacing: 'Small',
        isSubtle: true
      },
      {
        type: 'Table',
        columns: [
          { width: 1 },  // ID
          { width: 3 },  // Title
          { width: 2 },  // Due Date
          { width: 2 }   // Actions
        ],
        rows: tableRows
      }
    ]
  };

  // Add "more items" message if truncated
  if (hasMore) {
    const toggleId = 'moreActivities';

    card.actions = [
      {
        type: 'Action.ToggleVisibility',
        title: `View remaining ${remainingActivities.length} activities`,
        targetElements: [toggleId]
      }
    ];

    card.body.push({
      type: 'Container',
      id: toggleId,
      isVisible: false,
      items: [
        {
          type: 'Table',
          columns: [
            { width: 1 },
            { width: 3 },
            { width: 2 },
            { width: 2 }
          ],
          rows: [headerRow, ...remainingActivities.map(buildActivityRow)]
        }
      ]
    });
  }

  // Add timestamp
  card.body.push({
    type: 'TextBlock',
    text: `_Updated: ${new Date().toLocaleString()}_`,
    spacing: 'Small',
    isSubtle: true
  });

  // Create a proper MessageActivity instance
  const messageActivity = new MessageActivity();
  messageActivity.attachments = [{
    contentType: 'application/vnd.microsoft.card.adaptive',
    content: card
  }];

  return messageActivity;
}

/**
 * Formats activity data as simple markdown text (fallback)
 */
export function formatActivitiesAsMarkdown(activities: Activity[]): string {
  console.log(`MessageFormatter: Formatting ${activities.length} activities as markdown`);

  if (activities.length === 0) {
    return '🔔 **API Activities Update**\n\nNo activities found.';
  }

  const maxActivities = 5;
  const displayActivities = activities.slice(0, maxActivities);
  const hasMore = activities.length > maxActivities;

  let message = '🔔 **API Activities Update**\n\n';

  displayActivities.forEach((activity, index) => {
    message += `**${index + 1}. ${activity.title}**\n`;
    message += `   • ID: ${activity.id}\n`;
    message += `   • Due: ${formatDueDate(activity.dueDate)}\n`;
    message += `   • Status: ${activity.completed ? '✅ Complete' : '⏳ Pending'}\n\n`;
  });

  if (hasMore) {
    message += `_... and ${activities.length - maxActivities} more activities_\n\n`;
  }

  message += `_Updated: ${new Date().toLocaleString()}_`;

  return message;
}

/**
 * Helper function to format due date consistently
 */
function formatDueDate(dueDate: string): string {
  try {
    const date = new Date(dueDate);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch (error) {
    console.warn('MessageFormatter: Invalid date format:', dueDate);
    return dueDate; // Return original string if parsing fails
  }
}

/**
 * Main function to format activities with adaptive card preference
 */
export function formatActivities(activities: Activity[], preferTable: boolean = true): string | MessageActivity {
  if (preferTable) {
    return formatActivitiesAsTable(activities);
  } else {
    return formatActivitiesAsMarkdown(activities);
  }
}
