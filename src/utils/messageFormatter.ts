import { Activity } from '../types/api';
import { MessageActivity } from '@microsoft/teams.api';

/**
 * Helper function to split activities by ID threshold (< 10 vs >= 10)
 */
function splitActivitiesByThreshold(activities: Activity[]): { belowThreshold: Activity[]; aboveThreshold: Activity[] } {
  const belowThreshold = activities.filter(activity => activity.id < 10);
  const aboveThreshold = activities.filter(activity => activity.id >= 10);

  return { belowThreshold, aboveThreshold };
}

/**
 * Helper function to create bulk action button
 */
function createBulkActionButton(action: 'bulk_approve' | 'bulk_reject', activityIds: number[], title: string): any {
  return {
    type: 'Action.Submit',
    title,
    style: action === 'bulk_approve' ? 'positive' : 'destructive',
    data: {
      action,
      activityIds
    }
  };
}

/**
 * Helper function to create a table section with bulk actions
 */
function createTableSection(activities: Activity[], tableType: 'below' | 'above', sectionTitle: string): { body: any[]; actions?: any[] } {
  const maxActivities = 5; // Reduced per table to keep message manageable
  const displayActivities = activities.slice(0, maxActivities);
  const remainingActivities = activities.slice(maxActivities);
  const hasMore = remainingActivities.length > 0;

  const activityIds = activities.map(activity => activity.id);
  const bulkAction = tableType === 'below' ? 'bulk_approve' : 'bulk_reject';
  const bulkTitle = tableType === 'below' ? '✓ Approve All (ID < 10)' : '✗ Reject All (ID ≥ 10)';

  // Create table header row
  const headerRow = {
    type: 'TableRow',
    cells: [
      { type: 'TableCell', items: [{ type: 'TextBlock', text: '**ID**', weight: 'Bolder' }] },
      { type: 'TableCell', items: [{ type: 'TextBlock', text: '**Title**', weight: 'Bolder' }] },
      { type: 'TableCell', items: [{ type: 'TextBlock', text: '**Due Date**', weight: 'Bolder' }] },
      { type: 'TableCell', items: [{ type: 'TextBlock', text: '**Actions**', weight: 'Bolder' }] }
    ]
  };

  // Function to build individual activity rows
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

  // Build section body
  const sectionBody = [
    {
      type: 'TextBlock',
      text: `**${sectionTitle}**`,
      size: 'Medium',
      weight: 'Bolder',
      spacing: 'Medium'
    },
    {
      type: 'ActionSet',
      actions: [createBulkActionButton(bulkAction, activityIds, bulkTitle)]
    },
    {
      type: 'TextBlock',
      text: `Showing ${displayActivities.length} of ${activities.length} ${tableType} activities`,
      spacing: 'Small',
      isSubtle: true
    },
    {
      type: 'Table',
      columns: [
        { width: "auto" },    // ID - sizes to content
        { width: "stretch" }, // Title - takes remaining space
        { width: "auto" },    // Due Date - sizes to content
        { width: "auto" }     // Actions - sizes to buttons
      ],
      rows: tableRows
    }
  ];

  let actions: any[] | undefined;

  // Add collapsible section for remaining activities if needed
  if (hasMore) {
    const toggleId = `more${tableType}Activities`;
    const categoryLabel = tableType === 'below' ? 'activities (ID < 10)' : 'activities (ID ≥ 10)';

    actions = [
      {
        type: 'Action.ToggleVisibility',
        title: `View remaining ${remainingActivities.length} ${categoryLabel}`,
        targetElements: [toggleId]
      }
    ];

    sectionBody.push({
      type: 'Container',
      id: toggleId,
      isVisible: false,
      items: [
        {
          type: 'Table',
          columns: [
            { width: "auto" },    // ID - sizes to content
            { width: "stretch" }, // Title - takes remaining space
            { width: "auto" },    // Due Date - sizes to content
            { width: "auto" }     // Actions - sizes to buttons
          ],
          rows: [headerRow, ...remainingActivities.map(buildActivityRow)]
        }
      ]
    } as any);
  }

  return { body: sectionBody, actions };
}

/**
 * Formats activity data into Microsoft Teams Adaptive Card table format
 */
export function formatActivitiesAsTable(activities: Activity[]): MessageActivity {
  console.log(`MessageFormatter: Formatting ${activities.length} activities as table`);

  // Split activities by ID threshold
  const { belowThreshold, aboveThreshold } = splitActivitiesByThreshold(activities);
  console.log(`MessageFormatter: Split into ${belowThreshold.length} activities (ID < 10) and ${aboveThreshold.length} activities (ID ≥ 10)`);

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
        text: `Total: ${activities.length} activities (${belowThreshold.length} with ID < 10, ${aboveThreshold.length} with ID ≥ 10)`,
        spacing: 'Small',
        isSubtle: true
      }
    ]
  };

  // Add below threshold activities table if any exist
  if (belowThreshold.length > 0) {
    const belowTableData = createTableSection(belowThreshold, 'below', 'Activities (ID < 10)');
    card.body.push(...belowTableData.body);
    if (belowTableData.actions) {
      card.actions = card.actions || [];
      card.actions.push(...belowTableData.actions);
    }
  }

  // Add separator between tables
  if (belowThreshold.length > 0 && aboveThreshold.length > 0) {
    card.body.push({
      type: 'TextBlock',
      text: '---',
      spacing: 'Medium',
      horizontalAlignment: 'Center',
      isSubtle: true
    });
  }

  // Add above threshold activities table if any exist
  if (aboveThreshold.length > 0) {
    const aboveTableData = createTableSection(aboveThreshold, 'above', 'Activities (ID ≥ 10)');
    card.body.push(...aboveTableData.body);
    if (aboveTableData.actions) {
      card.actions = card.actions || [];
      card.actions.push(...aboveTableData.actions);
    }
  }

  // Add timestamp
  card.body.push({
    type: 'TextBlock',
    text: `_Updated: ${new Date().toLocaleString()}_`,
    spacing: 'Medium',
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
