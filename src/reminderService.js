

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const cron              = require('node-cron');
const nodemailer        = require('nodemailer');
const { notion, DB }    = require('./notionClient');
const escalationService = require('./escalationService');

const MAX_REMINDERS = parseInt(process.env.MAX_REMINDERS) || 3;

const titleVal = arr => arr?.[0]?.plain_text || '';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST, port: parseInt(process.env.SMTP_PORT) || 587, secure: false,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
});



async function getOverdueTasks() {
  const today = new Date().toISOString().split('T')[0];

  const res = await notion.databases.query({
    database_id: DB.tasks,
    filter: {
      and: [
        { property: 'Due Date',        date:     { on_or_before: today    } },
        { property: 'Status',          select:   { does_not_equal: 'Done' } },
        { property: 'Escalated',       checkbox: { equals: false          } },
      ]
    }
  });

  return res.results.map(p => ({
    id:             p.id,
    taskName:       titleVal(p.properties['Task Name']?.title),
    dueDate:        p.properties['Due Date']?.date?.start        || '',
    status:         p.properties['Status']?.select?.name         || '',
    reminderCount:  p.properties['Remainder Count']?.number      || 0,
    assignedToId:   p.properties['Assigned To']?.relation?.[0]?.id || null,
    projectId:      p.properties['Project']?.relation?.[0]?.id   || null,
    goalId:         p.properties['Goal']?.relation?.[0]?.id      || null,
    priority:       p.properties['Priority']?.number             || 3,
  }));
}



async function getMember(memberId) {
  const p = await notion.pages.retrieve({ page_id: memberId });
  return {
    id:             p.id,
    name:           titleVal(p.properties['Name']?.title),
    email:          p.properties['Email']?.email                    || '',
    role:           p.properties['Role']?.select?.name              || '',
    employeeId:     p.properties['Employee ID']?.number             || 0,
    hierarchyLevel: p.properties['Hierarchy Level']?.number         || 5,
    reportsToId:    p.properties['Report to']?.relation?.[0]?.id   || null,
  };
}



async function incrementReminderCount(taskId, currentCount) {
  await notion.pages.update({
    page_id: taskId,
    properties: { 'Remainder Count': { number: currentCount + 1 } }
  });
}



async function sendReminderEmail(task, member) {
  const num = task.reminderCount + 1;
  const daysLate = Math.max(0, Math.floor(
    (Date.now() - new Date(task.dueDate).getTime()) / 86400000
  ));

  await transporter.sendMail({
    from:    `"ATMS System" <${process.env.SMTP_USER}>`,
    to:      member.email,
    subject: `[Reminder #${num}] Task Overdue: ${task.taskName}`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:580px">
        <h2 style="color:#e74c3c">⏰ Task Reminder — Action Required</h2>
        <p>Hi <strong>${member.name}</strong>,</p>
        <p>This is automated reminder <strong>#${num} of ${MAX_REMINDERS}</strong>.</p>
        <table style="border-collapse:collapse;width:100%;margin:16px 0">
          <tr style="background:#f5f5f5">
            <td style="padding:10px;border:1px solid #ddd;font-weight:bold">Task</td>
            <td style="padding:10px;border:1px solid #ddd">${task.taskName}</td>
          </tr>
          <tr>
            <td style="padding:10px;border:1px solid #ddd;font-weight:bold">Due Date</td>
            <td style="padding:10px;border:1px solid #ddd;color:#e74c3c">
              ${task.dueDate} ${daysLate > 0 ? `(${daysLate} day(s) overdue)` : '(Due today)'}
            </td>
          </tr>
          <tr style="background:#f5f5f5">
            <td style="padding:10px;border:1px solid #ddd;font-weight:bold">Status</td>
            <td style="padding:10px;border:1px solid #ddd">${task.status}</td>
          </tr>
        </table>
        ${num >= MAX_REMINDERS
          ? `<div style="background:#ffeeba;padding:14px;border-radius:5px">
              ⚠️ <strong>Final Warning:</strong> This is your last reminder.
              If this task stays open it will be escalated to HR and your manager.
             </div>` : ''}
        <p>Please update your task status in Notion.</p>
        <p style="color:#999;font-size:12px">— Automated Task Management System</p>
      </div>`
  });

  console.log(`  📧 Reminder #${num} sent to ${member.email}`);
}



async function processTask(task) {
  console.log(`\n  📌 "${task.taskName}" | Due: ${task.dueDate} | Reminders sent: ${task.reminderCount}`);

  if (!task.assignedToId) {
    console.warn('     ⚠️  No assignee — skipping');
    return;
  }

  const member = await getMember(task.assignedToId);

  if (task.reminderCount < MAX_REMINDERS) {
    await sendReminderEmail(task, member);
    await incrementReminderCount(task.id, task.reminderCount);
    console.log(`     ✅ Reminder #${task.reminderCount + 1} sent.`);
  } else {
    console.log(`     🚨 Max reminders reached → escalating`);
    await escalationService.escalateTask(task, member);
  }
}



async function checkAndRemind() {
  console.log(`\n[${new Date().toLocaleString()}] 🔍 Running reminder check...`);

  const tasks = await getOverdueTasks();
  if (tasks.length === 0) {
    console.log('✅ No overdue tasks. All clear!');
    return { checked: 0, message: 'No overdue tasks.' };
  }

  console.log(`📋 Found ${tasks.length} overdue task(s):`);
  for (const task of tasks) await processTask(task);

  const msg = `Processed ${tasks.length} overdue task(s).`;
  console.log(`\n✅ ${msg}`);
  return { checked: tasks.length, message: msg };
}



function startScheduler() {
  console.log('⏰ ReminderService — daily 9AM scheduler started');
  checkAndRemind(); // run once immediately
  cron.schedule('0 9 * * *', () => checkAndRemind());
  console.log('✅ Cron running. Keep terminal open.\n');
}

module.exports = { startScheduler, checkAndRemind, getMember };