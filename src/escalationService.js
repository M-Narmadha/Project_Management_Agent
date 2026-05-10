

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const nodemailer     = require('nodemailer');
const { notion, DB } = require('./notionClient');
const groqClient     = require('./groqClient');

const titleVal = arr => arr?.[0]?.plain_text || '';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST, port: parseInt(process.env.SMTP_PORT) || 587, secure: false,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
});



async function getManager(memberId) {
  if (!memberId) return { name: 'N/A', email: '' };
  try {
    const p = await notion.pages.retrieve({ page_id: memberId });
    return {
      id:    p.id,
      name:  titleVal(p.properties['Name']?.title),
      email: p.properties['Email']?.email || '',
    };
  } catch { return { name: 'N/A', email: '' }; }
}



async function markEscalated(taskId) {
  await notion.pages.update({
    page_id: taskId,
    properties: { 'Escalated': { checkbox: true } }
  });
}


async function sendEscalationEmail(task, assignee, manager, aiReport) {
  const recipients = [process.env.HR_EMAIL, manager.email].filter(Boolean).join(', ');
  const daysLate = Math.max(0, Math.floor(
    (Date.now() - new Date(task.dueDate).getTime()) / 86400000
  ));

  await transporter.sendMail({
    from:    `"ATMS System" <${process.env.SMTP_USER}>`,
    to:      recipients,
    subject: `[ESCALATION] ${task.taskName} — ${assignee.name}`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:580px">
        <h2 style="color:#c0392b;border-bottom:2px solid #c0392b;padding-bottom:8px">
          🚨 ESCALATION NOTICE
        </h2>
        <table style="border-collapse:collapse;width:100%;margin:16px 0">
          <tr><td style="padding:8px;background:#f5f5f5;font-weight:bold">Task</td>
              <td style="padding:8px">${task.taskName}</td></tr>
          <tr><td style="padding:8px;font-weight:bold">Assigned To</td>
              <td style="padding:8px">${assignee.name} (ID: ${assignee.employeeId}) — ${assignee.role}</td></tr>
          <tr><td style="padding:8px;background:#f5f5f5;font-weight:bold;color:#e74c3c">Due Date</td>
              <td style="padding:8px;color:#e74c3c">${task.dueDate} (${daysLate} days overdue)</td></tr>
          <tr><td style="padding:8px;font-weight:bold">Reminders Sent</td>
              <td style="padding:8px">3 — all ignored</td></tr>
          <tr><td style="padding:8px;background:#f5f5f5;font-weight:bold">Manager</td>
              <td style="padding:8px;background:#f5f5f5">${manager.name}</td></tr>
        </table>
        <h3>AI Assessment</h3>
        <div style="background:#f8f9fa;padding:14px;border-left:4px solid #c0392b">
          ${aiReport.replace(/\n/g, '<br>')}
        </div>
        <div style="background:#fdecea;padding:14px;border-radius:5px;margin-top:16px">
          <strong>Action Required:</strong> Please follow up with ${assignee.name} immediately.
          Task flagged as <strong>ESCALATED</strong> in Notion.
        </div>
        <p style="color:#999;font-size:12px">— Automated Task Management System</p>
      </div>`
  });

  console.log(`  🚨 Escalation sent to: ${recipients}`);
}



async function escalateTask(task, assignee) {
  console.log(`\n   Escalating: "${task.taskName}"`);

  const manager = await getManager(assignee.reportsToId);
  console.log(`     Manager: ${manager.name}`);

 
  let aiReport = '';
  try {
    aiReport = await groqClient.generateEscalation(
      { taskName: task.taskName, dueDate: task.dueDate, projectName: 'Project' },
      assignee, manager
    );
  } catch {
    aiReport = `Task "${task.taskName}" assigned to ${assignee.name} is overdue. ` +
               `3 reminders were sent and ignored. Immediate action required.`;
  }

  await sendEscalationEmail(task, assignee, manager, aiReport);

 
  await markEscalated(task.id);
  console.log(`     ✅ Marked ESCALATED in Notion.`);
}

module.exports = { escalateTask };