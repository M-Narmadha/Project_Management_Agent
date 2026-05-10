
const { notion, DB } = require('./notionClient');
const groqClient     = require('./groqClient');
const richText = arr => arr?.[0]?.plain_text || '';
const titleVal = arr => arr?.[0]?.plain_text || '';



async function getPlanningProjects() {
  const res = await notion.databases.query({
    database_id: DB.projects,
    filter: { property: 'Status', select: { equals: 'Planning' } }
  });

  return res.results.map(p => ({
    id:          p.id,
    projectName: titleVal(p.properties['Project Name']?.title),
    sprintName:  richText(p.properties['Sprint Name']?.rich_text),
    sprintNo:    p.properties['Sprint Number']?.number || 1,
    startDate:   p.properties['Start Date']?.date?.start || '',
    endDate:     p.properties['End Date']?.date?.start   || '',
    source:      p.properties['Source']?.select?.name   || '',
  }));
}

async function getActiveMembers() {
  const res = await notion.databases.query({
    database_id: DB.teamMembers,
    filter: { property: 'Active', checkbox: { equals: true } }
  });

  return res.results.map(p => ({
    id:             p.id,
    name:           titleVal(p.properties['Name']?.title),
    email:          p.properties['Email']?.email || '',
    role:           p.properties['Role']?.select?.name || '',
    hierarchyLevel: p.properties['Hierarchy Level']?.number || 5,
    employeeId:     p.properties['Employee ID']?.number || 0,
    reportsToId:    p.properties['Report to']?.relation?.[0]?.id || null,
  }));
}

async function createGoal(goalData) {
  const res = await notion.pages.create({
    parent: { database_id: DB.goals },
    properties: {
      'Goal Name':       { title:    [{ text: { content: goalData.goalName } }] },
      'Start Date':      { date:     { start: goalData.startDate } },
      'Due Date':        { date:     { start: goalData.dueDate   } },
      'Priority':        { select:   { name: goalData.priority || 'Medium' } },
      'Status':          { select:   { name: 'Not Started' } },
      'Approval Status': { select:   { name: 'Pending'     } },
      'Description':     { rich_text:[{ text: { content: goalData.description || '' } }] },
      'Progress':        { number:   0  },
      'Weightage %':     { number:   0  },
      'Project':         { relation: [{ id: goalData.projectId    }] },
      'Assigned To':     { relation: [{ id: goalData.assignedToId }] },
    }
  });
  return res.id;

}

async function createTask(taskData) {
  const res = await notion.pages.create({
    parent: { database_id: DB.tasks },
    properties: {
      'Task Name':         { title:    [{ text: { content: taskData.taskName } }] },
      'Type':              { select:   { name: taskData.type      || 'Task'        } },
      'Status':            { select:   { name: 'To Do'                             } },
      'Priority':          { number:   taskData.priority          || 3              },
      'Due Date':         { date:     { start: taskData.dueDate  }                 },
      'Start Date':        { date:     { start: taskData.startDate || taskData.dueDate } },
      'Original Estimate': { number:   taskData.estimatedHours    || 0              },
      'Remaining':         { number:   taskData.estimatedHours    || 0              },
      'Completed':         { number:   0                                             },
      'Story Points':      { number:   taskData.storyPoints       || 1              },
      'Description':       { rich_text:[{ text: { content: taskData.description || '' } }] },
      'Activity':          { select:   { name: taskData.activity  || 'Development' } },
      'Remainder Count':   { number:   0                                             },
      'Escalated':         { checkbox: false                                          },
      'Goal':              { relation: [{ id: taskData.goalId       }]               },
      'Project':           { relation: [{ id: taskData.projectId    }]               },
      'Assigned To':       { relation: [{ id: taskData.assignedToId }]               },
    }
  });
  return res.id;
}

async function updateProjectStatus(projectId, status) {
  await notion.pages.update({
    page_id: projectId,
    properties: { 'Status': { select: { name: status } } }
  });
}

async function run() {
  console.log('\n🤖 TaskAnalyzer — Starting...\n');

  const projects = await getPlanningProjects();
  if (projects.length === 0) {
    console.log('✅ No projects in Planning status. Add a project to Notion first.');
    return { done: 0, message: 'No planning projects found.' };
  }
  console.log(`Found ${projects.length} project(s).`);

  const members = await getActiveMembers();
  if (members.length === 0) {
    console.log('No active team members. Add members to Notion first.');
    return { done: 0, message: 'No active team members.' };
  }
  console.log(`👥 Found ${members.length} member(s).\n`);

  let totalGoals = 0, totalTasks = 0;

  for (const project of projects) {
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(` Project: "${project.projectName}"`);

    // Call Groq LLM
    console.log('Calling Groq for task analysis...');
    let llmResult;
    try {
      llmResult = await groqClient.analyzeProject(project, members);
    } catch (err) {
      console.error(` LLM failed: ${err.message}`);
      continue;
    }

    const goals = llmResult.goals || [];
    console.log(`LLM returned ${goals.length} goal(s).\n`);

    for (const goalData of goals) {
      const assignedMember = members.find(m => m.id === goalData.assignedToId);
      if (!assignedMember) {
        console.warn(`  ⚠️  Goal "${goalData.goalName}" — invalid member ID, skipping`);
        continue;
      }

      console.log(`  📌 Goal: "${goalData.goalName}" → ${assignedMember.name}`);

      const goalId = await createGoal({
        goalName:     goalData.goalName,
        projectId:    project.id,
        assignedToId: goalData.assignedToId,
        startDate:    project.startDate,
        dueDate:      goalData.dueDate,
        priority:     goalData.priority,
        description:  goalData.description,
      });
      totalGoals++;

      for (const taskData of goalData.tasks || []) {
        const taskMember = members.find(m => m.id === taskData.assignedToId);
        if (!taskMember) {
          console.warn(`Task "${taskData.taskName}" — invalid member ID, skipping`);
          continue;
        }

        await createTask({
          taskName:       taskData.taskName,
          goalId,
          projectId:      project.id,
          assignedToId:   taskData.assignedToId,
          estimatedHours: taskData.estimatedHours,
          storyPoints:    taskData.storyPoints,
          priority:       taskData.priority,
          dueDate:        taskData.dueDate,
          startDate:      project.startDate,
          type:           taskData.type,
          activity:       taskData.activity,
          description:    taskData.description,
        });
        totalTasks++;
        console.log(`✅ Task: "${taskData.taskName}" → ${taskMember.name}`);
      }
    }

    await updateProjectStatus(project.id, 'In Progress');
    console.log(`\n✅ "${project.projectName}" done!\n`);
  }

  const msg = `Created ${totalGoals} goals and ${totalTasks} tasks.`;
  console.log(`${msg}`);
  return { done: projects.length, totalGoals, totalTasks, message: msg };
}

module.exports = { run };