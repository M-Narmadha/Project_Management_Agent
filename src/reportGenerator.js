
const { notion, DB } = require('./notionClient');
const groqClient     = require('./groqClient');
const timeLogService = require('./timeLogService');

const titleVal = arr => arr?.[0]?.plain_text || '';
const richText = arr => arr?.[0]?.plain_text || '';


async function getInProgressProjects() {
  const res = await notion.databases.query({
    database_id: DB.projects,
    filter: { property: 'Status', select: { equals: 'In Progress' } }
  });

  return res.results.map(p => ({
    id:          p.id,
    projectName: titleVal(p.properties['Project Name']?.title),
    sprintName:  richText(p.properties['Sprint Name']?.rich_text) || 'Sprint',
    startDate:   p.properties['Start Date']?.date?.start || '',
    endDate:     p.properties['End Date']?.date?.start   || '',
  }));
}

async function getProjectTasks(projectId) {
  const res = await notion.databases.query({
    database_id: DB.tasks,
    filter: { property: 'Project', relation: { contains: projectId } }
  });

  return res.results.map(p => ({
    id:           p.id,
    taskName:     titleVal(p.properties['Task Name']?.title),
    status:       p.properties['Status']?.select?.name        || '',
    storyPoints:  p.properties['Story Points']?.number        || 0,
    estimatedHrs: p.properties['Original Estimate']?.number   || 0,
    completedHrs: p.properties['Completed']?.number           || 0,
    remainingHrs: p.properties['Remaining']?.number           || 0,
    dueDate:      p.properties['Due Date']?.date?.start       || '',
  }));
}



function computeMetrics(tasks, timeLogs) {
  const totalTasks     = tasks.length;
  const completedTasks = tasks.filter(t => t.status === 'Done').length;
  const completionPct  = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;

  // "Original Estimate" column = planned hours
  const plannedHours   = tasks.reduce((s, t) => s + (t.estimatedHrs || 0), 0);

  // Remaining hours from open tasks
  const remainingHrs   = tasks
    .filter(t => t.status !== 'Done')
    .reduce((s, t) => s + (t.remainingHrs || 0), 0);

  // Tasks with no estimate
  const itemsNotEst    = tasks.filter(t => !t.estimatedHrs || t.estimatedHrs === 0).length;

  // Actual hours from Time Log (Hours + Minutes/60)
  const actualHours    = timeLogs.reduce((s, l) => s + (l.hours || 0) + (l.minutes || 0) / 60, 0);

  // Total scope = sum of all original estimates
  const totalScope     = plannedHours;

  // Daily burndown
  const dailyBurndown = {};
  tasks.filter(t => t.status === 'Done' && t.dueDate).forEach(t => {
    dailyBurndown[t.dueDate] = (dailyBurndown[t.dueDate] || 0) + 1;
  });

  return {
    totalTasks,
    completedTasks,
    completionPct:  parseFloat(completionPct.toFixed(1)),
    plannedHours:   parseFloat(plannedHours.toFixed(2)),
    actualHours:    parseFloat(actualHours.toFixed(2)),
    remainingHrs:   parseFloat(remainingHrs.toFixed(2)),
    totalScope:     parseFloat(totalScope.toFixed(2)),
    itemsNotEst,
    dailyBurndown,
  };
}

async function writeReport(reportData) {
  await notion.pages.create({
    parent: { database_id: DB.sprintReports },
    properties: {
      'Report Name':        { title:    [{ text: { content: reportData.reportName } }] },
      'Project':            { relation: [{ id: reportData.projectId }] },
      'Total Tasks':        { number:   reportData.totalTasks      },
      'Completed Tasks':    { number:   reportData.completedTasks  },
      'Total Scope':        { number:   reportData.totalScope      },
      'Remaining Work':     { number:   reportData.remainingHrs    },
      'Planned Hours':      { number:   reportData.plannedHours    },
      'Actual Hours':       { number:   reportData.actualHours     },
      'Items not estimated':{ number:   reportData.itemsNotEst     },
      'AI Summary':         { rich_text:[{ text: { content: reportData.aiSummary } }] },
    }
  });
}


async function run() {
  console.log('\n📊 ReportGenerator — Starting...\n');

  const projects = await getInProgressProjects();
  if (projects.length === 0) {
    console.log('⚠️  No In Progress projects. Run assignAI first.');
    return { done: 0, message: 'No in-progress projects.' };
  }

  console.log(`📋 Found ${projects.length} project(s).\n`);
  let reportsCreated = 0;

  for (const project of projects) {
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(`📈 "${project.projectName}" — ${project.sprintName}`);

    const tasks = await getProjectTasks(project.id);
    if (tasks.length === 0) { console.log('   ⚠️  No tasks. Skipping.'); continue; }
    console.log(`   Tasks: ${tasks.length}`);

    const timeLogs = await timeLogService.getTimeLogsForTasks(tasks.map(t => t.id));
    console.log(`   Time logs: ${timeLogs.length}`);

    const metrics = computeMetrics(tasks, timeLogs);
    console.log(`   Completion: ${metrics.completionPct}% | Planned: ${metrics.plannedHours}h | Actual: ${metrics.actualHours}h`);

    const openTasks = tasks.filter(t => t.status !== 'Done').map(t => t.taskName);
    let aiSummary = '';
    try {
      aiSummary = await groqClient.generateSprintSummary({
        sprintName: project.sprintName, ...metrics, openTasks
      });
      console.log('   ✅ AI summary generated.');
    } catch {
      aiSummary = `Sprint "${project.sprintName}": ${metrics.completionPct}% complete. ` +
                  `${metrics.completedTasks}/${metrics.totalTasks} tasks done. ` +
                  `Actual: ${metrics.actualHours}h vs Planned: ${metrics.plannedHours}h.`;
    }

    await writeReport({
      reportName: `${project.sprintName} — Sprint Report`,
      projectId:  project.id,
      aiSummary,
      ...metrics,
    });

    console.log(`   ✅ Report written to Notion!\n`);
    reportsCreated++;
  }

  const msg = `Created ${reportsCreated} sprint report(s).`;
  console.log(`🎉 ${msg}`);
  return { done: reportsCreated, message: msg };
}

module.exports = { run };