

const { notion, DB } = require('./notionClient');

const titleVal = arr => arr?.[0]?.plain_text || '';
const richText = arr => arr?.[0]?.plain_text || '';

async function getTimeLogsForTasks(taskIds) {
  const allLogs = [];

  for (const taskId of taskIds) {
    try {
      const res = await notion.databases.query({
        database_id: DB.timeLogs,
        filter: {
          property: 'Task',          
          relation: { contains: taskId }
        }
      });

      const logs = res.results.map(p => ({
        id:      p.id,
        logEntry:titleVal(p.properties['Log Entry']?.title),
        date:    p.properties['Date']?.date?.start    || '',
        hours:   p.properties['Hours']?.number        || 0,
        minutes: p.properties['Minutes']?.number      || 0,
        type:    p.properties['Type']?.select?.name   || '',
        comment: richText(p.properties['Comment']?.rich_text),
        taskId,
        userId:  p.properties['User']?.relation?.[0]?.id || null,
      }));

      allLogs.push(...logs);
    } catch (err) {
      console.warn(`Could not fetch logs for task ${taskId}: ${err.message}`);
    }
  }

  return allLogs;
}

module.exports = { getTimeLogsForTasks };