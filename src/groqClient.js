

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const Groq = require('groq-sdk');

const groq  = new Groq({ apiKey: process.env.GROQ_API_KEY });
const MODEL = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';


async function analyzeProject(project, teamMembers) {
  const teamRoster = teamMembers.map(m =>
    `ID: ${m.id} | Name: ${m.name} | Role: ${m.role}`
  ).join('\n');

  const prompt = `Return ONLY a JSON object. No markdown. No explanation. No extra text.

PROJECT: ${project.projectName}
START: ${project.startDate}
END: ${project.endDate}

TEAM:
${teamRoster}

Use ONLY the exact IDs from the TEAM list above.
Create exactly 2 goals with exactly 2 tasks each.
Fill in real goal names and task names based on the project.

{"goals":[{"goalName":"Goal 1","assignedToId":"REPLACE_WITH_ID","dueDate":"2026-05-20","priority":"High","description":"desc","tasks":[{"taskName":"Task 1","assignedToId":"REPLACE_WITH_ID","estimatedHours":8,"storyPoints":3,"priority":2,"dueDate":"2026-05-15","type":"Feature","activity":"Development","description":"desc"},{"taskName":"Task 2","assignedToId":"REPLACE_WITH_ID","estimatedHours":4,"storyPoints":2,"priority":3,"dueDate":"2026-05-18","type":"Task","activity":"Testing","description":"desc"}]},{"goalName":"Goal 2","assignedToId":"REPLACE_WITH_ID","dueDate":"2026-05-28","priority":"Medium","description":"desc","tasks":[{"taskName":"Task 3","assignedToId":"REPLACE_WITH_ID","estimatedHours":6,"storyPoints":3,"priority":2,"dueDate":"2026-05-22","type":"Feature","activity":"Development","description":"desc"},{"taskName":"Task 4","assignedToId":"REPLACE_WITH_ID","estimatedHours":3,"storyPoints":1,"priority":3,"dueDate":"2026-05-25","type":"Task","activity":"Testing","description":"desc"}]}]}

Replace all REPLACE_WITH_ID with actual IDs from TEAM. Return ONLY the JSON.`;

  const response = await groq.chat.completions.create({
    model:       MODEL,
    messages:    [{ role: 'user', content: prompt }],
    temperature: 0.1,
    max_tokens:  1500,
  });

  const text  = response.choices[0].message.content.trim();
  const clean = text
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/, '')
    .trim();

  try {
    return JSON.parse(clean);
  } catch (err) {
    console.error('❌ Groq returned invalid JSON:', clean.slice(0, 300));
    throw new Error('LLM did not return valid JSON. Check your project description.');
  }
}


async function generateEscalation(taskDetails, assignee, manager) {
  const daysLate = Math.max(0, Math.floor(
    (Date.now() - new Date(taskDetails.dueDate).getTime()) / 86400000
  ));

  const response = await groq.chat.completions.create({
    model:    MODEL,
    messages: [{
      role: 'user',
      content: `Write a formal escalation notice (2-3 paragraphs) for this overdue task.

Task: ${taskDetails.taskName}
Project: ${taskDetails.projectName}
Assigned to: ${assignee.name} (${assignee.employeeId || 'N/A'}) — ${assignee.role}
Due date: ${taskDetails.dueDate} (${daysLate} days overdue)
Reminders sent: 3 (all ignored)
Manager: ${manager.name}

Cover: (1) what the task is and why it matters, (2) impact of delay, (3) recommended action.
Write in formal HR/management tone.`
    }],
    temperature: 0.4,
    max_tokens:  600,
  });

  return response.choices[0].message.content.trim();
}


async function generateSprintSummary(metrics) {
  const response = await groq.chat.completions.create({
    model:    MODEL,
    messages: [{
      role: 'user',
      content: `Write a professional sprint performance summary (2-3 paragraphs).

Sprint: ${metrics.sprintName}
Total Tasks: ${metrics.totalTasks}
Completed: ${metrics.completedTasks} (${metrics.completionPct.toFixed(1)}%)
Planned Hours: ${metrics.plannedHours}
Actual Hours: ${metrics.actualHours}
Hour Variance: ${(metrics.actualHours - metrics.plannedHours).toFixed(1)}
Remaining Hours: ${metrics.remainingHrs}
Tasks Without Estimates: ${metrics.itemsNotEst}
Open Tasks: ${metrics.openTasks.join(', ') || 'None'}

Cover: (1) overall sprint health, (2) time tracking analysis, (3) risks and recommendations.`
    }],
    temperature: 0.5,
    max_tokens:  600,
  });

  return response.choices[0].message.content.trim();
}


module.exports = { analyzeProject, generateEscalation, generateSprintSummary };