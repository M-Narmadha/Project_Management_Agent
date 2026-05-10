

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const nodemailer     = require('nodemailer');
const { notion, DB } = require('./notionClient');

const MAX_LEVELS = 3;

const titleVal = arr => arr?.[0]?.plain_text || '';
const richText = arr => arr?.[0]?.plain_text || '';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST, port: parseInt(process.env.SMTP_PORT) || 587, secure: false,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
});



async function getPendingGoals() {
  const res = await notion.databases.query({
    database_id: DB.goals,
    filter: { property: 'Approval Status', select: { equals: 'Pending' } }
  });

  return res.results.map(p => ({
    id:           p.id,
    goalName:     titleVal(p.properties['Goal Name']?.title),
    assignedToId: p.properties['Assigned To']?.relation?.[0]?.id || null,
    projectId:    p.properties['Project']?.relation?.[0]?.id     || null,
    description:  richText(p.properties['Description']?.rich_text),
    dueDate:      p.properties['Due Date']?.date?.start          || '',
  }));
}



async function getMember(memberId) {
  if (!memberId) return null;
  try {
    const p = await notion.pages.retrieve({ page_id: memberId });
    return {
      id:          p.id,
      name:        titleVal(p.properties['Name']?.title),
      email:       p.properties['Email']?.email                  || '',
      employeeId:  p.properties['Employee ID']?.number           || 0,
      reportsToId: p.properties['Report to']?.relation?.[0]?.id || null,
    };
  } catch { return null; }
}



async function buildApprovalChain(submitter) {
  const chain = [];
  let currentId = submitter.reportsToId;

  for (let i = 0; i < MAX_LEVELS; i++) {
    if (!currentId) break;
    const member = await getMember(currentId);
    if (!member) break;
    chain.push(member);
    currentId = member.reportsToId;
  }

  return chain;
}



async function createApprovalRecord(goal, approver, level) {
  await notion.pages.create({
    parent: { database_id: DB.approvals },
    properties: {
      'Approval Entry': { title:    [{ text: { content: `${goal.goalName} — Level ${level}` } }] },
      'Goal':           { relation: [{ id: goal.id        }] },
      'Approver':       { relation: [{ id: approver.id    }] },
      'Approval Level': { number:   level                    },
      'Status':         { select:   { name: 'Pending'     }  },
      'Employee ID':    { rich_text:[{ text: { content: String(approver.employeeId || '') } }] },
    }
  });
}



async function sendApprovalEmail(goal, submitterName, approver, level) {
  if (!approver.email) {
    console.warn(`     ⚠️  No email for ${approver.name} — skipping`);
    return;
  }

  await transporter.sendMail({
    from:    `"ATMS System" <${process.env.SMTP_USER}>`,
    to:      approver.email,
    subject: `[Approval Required — Level ${level}] ${goal.goalName}`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:580px">
        <h2 style="color:#2980b9">✅ Approval Required (Level ${level})</h2>
        <p>Hi <strong>${approver.name}</strong>,</p>
        <p>A goal requires your Level ${level} approval:</p>
        <table style="border-collapse:collapse;width:100%;margin:16px 0">
          <tr style="background:#f5f5f5">
            <td style="padding:10px;border:1px solid #ddd;font-weight:bold">Goal</td>
            <td style="padding:10px;border:1px solid #ddd">${goal.goalName}</td>
          </tr>
          <tr>
            <td style="padding:10px;border:1px solid #ddd;font-weight:bold">Submitted By</td>
            <td style="padding:10px;border:1px solid #ddd">${submitterName}</td>
          </tr>
          <tr style="background:#f5f5f5">
            <td style="padding:10px;border:1px solid #ddd;font-weight:bold">Due Date</td>
            <td style="padding:10px;border:1px solid #ddd">${goal.dueDate}</td>
          </tr>
          <tr>
            <td style="padding:10px;border:1px solid #ddd;font-weight:bold">Description</td>
            <td style="padding:10px;border:1px solid #ddd">${goal.description}</td>
          </tr>
        </table>
        <p>Please update the Approval Status in Notion: <strong>Approved</strong> or <strong>Rejected</strong>.</p>
        <p style="color:#999;font-size:12px">— Automated Task Management System</p>
      </div>`
  });

  console.log(`     📩 Email → ${approver.name} (${approver.email}) Level ${level}`);
}



async function run() {
  console.log('\n✅ ApprovalService — Starting...\n');

  const goals = await getPendingGoals();
  if (goals.length === 0) {
    console.log('✅ No goals pending approval.');
    return { done: 0, message: 'No pending goals.' };
  }

  console.log(`📋 Found ${goals.length} pending goal(s).\n`);
  let processed = 0;

  for (const goal of goals) {
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(`🎯 Goal: "${goal.goalName}"`);

    if (!goal.assignedToId) { console.warn('   ⚠️  No assignee'); continue; }

    const submitter = await getMember(goal.assignedToId);
    if (!submitter) { console.warn('   ⚠️  Submitter not found'); continue; }
    console.log(`   Submitted by: ${submitter.name}`);

    const chain = await buildApprovalChain(submitter);
    if (chain.length === 0) { console.warn('   ⚠️  No approvers in hierarchy'); continue; }
    console.log(`   Chain: ${chain.map(m => m.name).join(' → ')}\n`);

    for (let i = 0; i < chain.length; i++) {
      const approver = chain[i];
      const level    = i + 1;
      await createApprovalRecord(goal, approver, level);
      await sendApprovalEmail(goal, submitter.name, approver, level);
      console.log(`   ✅ Level ${level} approval record created.`);
    }

    processed++;
    console.log(`   ✅ Routed through ${chain.length} level(s).\n`);
  }

  const msg = `Routed ${processed} goal(s) for approval.`;
  console.log(`${msg}`);
  return { done: processed, message: msg };
}

module.exports = { run };