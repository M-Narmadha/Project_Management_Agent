// ════════════════════════════════════════════════════════════
// generateReport.js
// ════════════════════════════════════════════════════════════
// Generates a professional PDF sprint report from Notion data
//
// READS FROM NOTION:
//   PROJECTS    → project details
//   GOALS       → all goals for project
//   TASKS       → all tasks with status
//   TEAM MEMBERS → assignee names
//
// OUTPUT:
//   sprint-report.pdf in your project folder
//
// RUN: node generateReport.js
// ════════════════════════════════════════════════════════════

require('dotenv').config();
const PDFDocument = require('pdfkit');
const fs          = require('fs');
const path        = require('path');
const { Client }  = require('@notionhq/client');

const notion = new Client({ auth: process.env.NOTION_TOKEN });

const DB = {
  teamMembers:   process.env.NOTION_TEAM_MEMBERS_DB,
  projects:      process.env.NOTION_PROJECTS_DB,
  goals:         process.env.NOTION_GOALS_DB,
  tasks:         process.env.NOTION_TASKS_DB,
};

// ── Colors ───────────────────────────────────────────────────
const COLORS = {
  primary:    '#2C3E50',
  secondary:  '#3498DB',
  success:    '#27AE60',
  warning:    '#F39C12',
  danger:     '#E74C3C',
  light:      '#ECF0F1',
  white:      '#FFFFFF',
  gray:       '#95A5A6',
  darkGray:   '#7F8C8D',
};

// ── Helpers ───────────────────────────────────────────────────
const titleVal = arr => arr?.[0]?.plain_text || 'N/A';
const richText = arr => arr?.[0]?.plain_text || '';


// ════════════════════════════════════════════════════════════
// FETCH DATA FROM NOTION
// ════════════════════════════════════════════════════════════
async function fetchReportData() {
  console.log('📊 Fetching data from Notion...');

  // Get In Progress projects
  const projectsRes = await notion.databases.query({
    database_id: DB.projects,
    filter: { property: 'Status', select: { equals: 'In Progress' } }
  });

  if (projectsRes.results.length === 0) {
    throw new Error('No In Progress projects found. Run assignAI first.');
  }

  const project = projectsRes.results[0];
  const projectData = {
    id:          project.id,
    name:        titleVal(project.properties['Project Name']?.title),
    sprintName:  richText(project.properties['Sprint Name']?.rich_text),
    sprintNo:    project.properties['Sprint Number']?.number || 1,
    startDate:   project.properties['Start Date']?.date?.start || '',
    endDate:     project.properties['End Date ']?.date?.start || project.properties['End Date']?.date?.start || '',
    status:      project.properties['Status']?.select?.name || '',
  };
  console.log(`  ✅ Project: ${projectData.name}`);

  // Get all goals for this project
  const goalsRes = await notion.databases.query({
    database_id: DB.goals,
    filter: { property: 'Project', relation: { contains: projectData.id } }
  });

  const goals = goalsRes.results.map(g => ({
    id:             g.id,
    name:           titleVal(g.properties['Goal Name']?.title),
    status:         g.properties['Status']?.select?.name || 'Not Started',
    approvalStatus: g.properties['Approval Status']?.select?.name || 'Pending',
    dueDate:        g.properties['Due Date']?.date?.start || '',
    priority:       g.properties['Priority']?.select?.name || 'Medium',
    progress:       g.properties['Progress']?.number || 0,
  }));
  console.log(`  ✅ Goals: ${goals.length}`);

  // Get all tasks for this project
  const tasksRes = await notion.databases.query({
    database_id: DB.tasks,
    filter: { property: 'Project', relation: { contains: projectData.id } }
  });

  const tasks = tasksRes.results.map(t => ({
    id:             t.id,
    name:           titleVal(t.properties['Task Name']?.title),
    status:         t.properties['Status']?.select?.name || 'To Do',
    priority:       t.properties['Priority']?.number || 3,
    dueDate:        t.properties['Due Date']?.date?.start || '',
    estimatedHrs:   t.properties['Original Estimate']?.number || 0,
    completedHrs:   t.properties['Completed']?.number || 0,
    remainingHrs:   t.properties['Remaining']?.number || 0,
    storyPoints:    t.properties['Story Points']?.number || 0,
    assignedToId:   t.properties['Assigned To']?.relation?.[0]?.id || null,
    reminderCount:  t.properties['Remainder Count']?.number || 0,
    escalated:      t.properties['Escalated']?.checkbox || false,
    activity:       t.properties['Activity']?.select?.name || '',
    type:           t.properties['Type']?.select?.name || '',
  }));
  console.log(`  ✅ Tasks: ${tasks.length}`);

  // Get team members
  const membersRes = await notion.databases.query({
    database_id: DB.teamMembers,
  });

  const members = {};
  membersRes.results.forEach(m => {
    members[m.id] = titleVal(m.properties['Name']?.title);
  });
  console.log(`  ✅ Team Members: ${Object.keys(members).length}`);

  // Compute metrics
  const totalTasks     = tasks.length;
  const completedTasks = tasks.filter(t => t.status === 'Done').length;
  const inProgress     = tasks.filter(t => t.status === 'In Progress').length;
  const toDo           = tasks.filter(t => t.status === 'To Do').length;
  const blocked        = tasks.filter(t => t.status === 'Blocked').length;
  const completionPct  = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  const plannedHours   = tasks.reduce((s, t) => s + (t.estimatedHrs || 0), 0);
  const actualHours    = tasks.reduce((s, t) => s + (t.completedHrs || 0), 0);
  const remainingHrs   = tasks.reduce((s, t) => s + (t.remainingHrs || 0), 0);
  const totalPoints    = tasks.reduce((s, t) => s + (t.storyPoints || 0), 0);
  const escalatedTasks = tasks.filter(t => t.escalated).length;
  const noEstimate     = tasks.filter(t => !t.estimatedHrs || t.estimatedHrs === 0).length;

  return {
    project: projectData,
    goals,
    tasks,
    members,
    metrics: {
      totalTasks, completedTasks, inProgress, toDo, blocked,
      completionPct, plannedHours, actualHours, remainingHrs,
      totalPoints, escalatedTasks, noEstimate,
      hourVariance: actualHours - plannedHours,
    }
  };
}


// ════════════════════════════════════════════════════════════
// GENERATE PDF
// ════════════════════════════════════════════════════════════
function generatePDF(data, outputPath) {
  const { project, goals, tasks, members, metrics } = data;
  const doc = new PDFDocument({ margin: 50, size: 'A4' });

  doc.pipe(fs.createWriteStream(outputPath));

  // ── PAGE 1: HEADER ────────────────────────────────────────
  // Header background
  doc.rect(0, 0, doc.page.width, 120).fill(COLORS.primary);

  // Title
  doc.fillColor(COLORS.white)
     .fontSize(24)
     .font('Helvetica-Bold')
     .text('SPRINT PERFORMANCE REPORT', 50, 35);

  doc.fontSize(14)
     .font('Helvetica')
     .text(`${project.name} — ${project.sprintName}`, 50, 68);

  doc.fontSize(10)
     .fillColor('#BDC3C7')
     .text(`Generated: ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}   |   Sprint: ${project.startDate} to ${project.endDate}`, 50, 92);

  // ── METRICS CARDS ─────────────────────────────────────────
  doc.moveDown(4);
  let cardY = 140;

  function drawCard(x, y, width, height, title, value, color) {
    doc.rect(x, y, width, height).fill(color);
    doc.fillColor(COLORS.white)
       .fontSize(9)
       .font('Helvetica')
       .text(title, x + 10, y + 10, { width: width - 20 });
    doc.fontSize(22)
       .font('Helvetica-Bold')
       .text(String(value), x + 10, y + 26, { width: width - 20 });
  }

  const cardW = 118;
  const cardH = 65;
  const gap   = 8;

  drawCard(50,              cardY, cardW, cardH, 'TOTAL TASKS',      metrics.totalTasks,      COLORS.secondary);
  drawCard(50 + cardW + gap, cardY, cardW, cardH, 'COMPLETED',       metrics.completedTasks,  COLORS.success);
  drawCard(50 + (cardW + gap) * 2, cardY, cardW, cardH, 'IN PROGRESS', metrics.inProgress,   COLORS.warning);
  drawCard(50 + (cardW + gap) * 3, cardY, cardW, cardH, 'COMPLETION %', `${metrics.completionPct}%`, '#8E44AD');

  cardY += cardH + gap;
  drawCard(50,              cardY, cardW, cardH, 'PLANNED HOURS',    `${metrics.plannedHours}h`, '#16A085');
  drawCard(50 + cardW + gap, cardY, cardW, cardH, 'ACTUAL HOURS',    `${metrics.actualHours}h`, '#D35400');
  drawCard(50 + (cardW + gap) * 2, cardY, cardW, cardH, 'REMAINING',  `${metrics.remainingHrs}h`, '#C0392B');
  drawCard(50 + (cardW + gap) * 3, cardY, cardW, cardH, 'STORY POINTS', metrics.totalPoints, '#2980B9');

  // ── COMPLETION BAR ────────────────────────────────────────
  const barY = cardY + cardH + 20;
  doc.fillColor(COLORS.primary)
     .fontSize(11)
     .font('Helvetica-Bold')
     .text('SPRINT COMPLETION', 50, barY);

  const barBgY = barY + 18;
  doc.rect(50, barBgY, 495, 18).fill(COLORS.light);
  const fillWidth = Math.round((metrics.completionPct / 100) * 495);
  const barColor = metrics.completionPct >= 75 ? COLORS.success :
                   metrics.completionPct >= 50 ? COLORS.warning : COLORS.danger;
  doc.rect(50, barBgY, fillWidth, 18).fill(barColor);
  doc.fillColor(COLORS.white)
     .fontSize(9)
     .font('Helvetica-Bold')
     .text(`${metrics.completionPct}%`, 50 + fillWidth - 30, barBgY + 4);

  // ── GOALS TABLE ───────────────────────────────────────────
  const goalsY = barBgY + 40;
  doc.fillColor(COLORS.primary)
     .fontSize(13)
     .font('Helvetica-Bold')
     .text('GOALS OVERVIEW', 50, goalsY);

  // Table header
  const tblY = goalsY + 20;
  doc.rect(50, tblY, 495, 22).fill(COLORS.primary);
  doc.fillColor(COLORS.white).fontSize(9).font('Helvetica-Bold');
  doc.text('GOAL NAME',      58,  tblY + 7);
  doc.text('PRIORITY',       270, tblY + 7);
  doc.text('STATUS',         330, tblY + 7);
  doc.text('APPROVAL',       410, tblY + 7);
  doc.text('DUE DATE',       470, tblY + 7);

  let rowY = tblY + 22;
  goals.forEach((goal, i) => {
    const bg = i % 2 === 0 ? COLORS.white : '#F8F9FA';
    doc.rect(50, rowY, 495, 20).fill(bg);
    doc.fillColor(COLORS.primary).fontSize(8).font('Helvetica');
    doc.text(goal.name.slice(0, 35),  58,  rowY + 6);
    doc.text(goal.priority,           270, rowY + 6);

    const statusColor = goal.status === 'Done' ? COLORS.success :
                        goal.status === 'In Progress' ? COLORS.warning : COLORS.gray;
    doc.fillColor(statusColor).text(goal.status, 330, rowY + 6);

    const approvalColor = goal.approvalStatus === 'Approved' ? COLORS.success :
                          goal.approvalStatus === 'Rejected' ? COLORS.danger : COLORS.warning;
    doc.fillColor(approvalColor).text(goal.approvalStatus, 410, rowY + 6);
    doc.fillColor(COLORS.darkGray).text(goal.dueDate || '-', 470, rowY + 6);
    rowY += 20;
  });

  // ── NEW PAGE: TASKS ───────────────────────────────────────
  doc.addPage();

  // Page 2 header
  doc.rect(0, 0, doc.page.width, 50).fill(COLORS.primary);
  doc.fillColor(COLORS.white)
     .fontSize(16)
     .font('Helvetica-Bold')
     .text('TASK BREAKDOWN', 50, 17);

  // Tasks table
  let taskY = 70;
  doc.rect(50, taskY, 495, 22).fill(COLORS.primary);
  doc.fillColor(COLORS.white).fontSize(8).font('Helvetica-Bold');
  doc.text('TASK NAME',      58,  taskY + 7);
  doc.text('ASSIGNEE',       230, taskY + 7);
  doc.text('STATUS',         310, taskY + 7);
  doc.text('EST HRS',        370, taskY + 7);
  doc.text('DONE HRS',       410, taskY + 7);
  doc.text('POINTS',         455, taskY + 7);
  doc.text('ESCALATED',      490, taskY + 7);

  taskY += 22;
  tasks.forEach((task, i) => {
    if (taskY > 760) {
      doc.addPage();
      taskY = 50;
    }

    const bg = i % 2 === 0 ? COLORS.white : '#F8F9FA';
    doc.rect(50, taskY, 495, 20).fill(bg);
    doc.fillColor(COLORS.primary).fontSize(7.5).font('Helvetica');

    const assigneeName = members[task.assignedToId] || 'Unassigned';
    doc.text(task.name.slice(0, 28),          58,  taskY + 6);
    doc.text(assigneeName.slice(0, 15),       230, taskY + 6);

    const sColor = task.status === 'Done'        ? COLORS.success :
                   task.status === 'In Progress' ? COLORS.warning :
                   task.status === 'Blocked'     ? COLORS.danger  : COLORS.gray;
    doc.fillColor(sColor).text(task.status,   310, taskY + 6);
    doc.fillColor(COLORS.primary);
    doc.text(`${task.estimatedHrs}h`,         370, taskY + 6);
    doc.text(`${task.completedHrs}h`,         410, taskY + 6);
    doc.text(String(task.storyPoints),        455, taskY + 6);

    if (task.escalated) {
      doc.fillColor(COLORS.danger).text('YES', 490, taskY + 6);
    } else {
      doc.fillColor(COLORS.gray).text('-', 490, taskY + 6);
    }

    taskY += 20;
  });

  // ── SUMMARY SECTION ───────────────────────────────────────
  if (taskY > 650) { doc.addPage(); taskY = 50; }
  else taskY += 30;

  doc.rect(50, taskY, 495, 1).fill(COLORS.light);
  taskY += 15;

  doc.fillColor(COLORS.primary)
     .fontSize(13)
     .font('Helvetica-Bold')
     .text('SPRINT SUMMARY', 50, taskY);

  taskY += 20;
  const summaryItems = [
    ['Total Story Points',    metrics.totalPoints],
    ['Tasks with No Estimate',metrics.noEstimate],
    ['Escalated Tasks',       metrics.escalatedTasks],
    ['Hour Variance',         `${metrics.hourVariance >= 0 ? '+' : ''}${metrics.hourVariance.toFixed(1)}h`],
    ['Blocked Tasks',         metrics.blocked],
  ];

  summaryItems.forEach(([label, value], i) => {
    const bg = i % 2 === 0 ? '#F8F9FA' : COLORS.white;
    doc.rect(50, taskY, 495, 22).fill(bg);
    doc.fillColor(COLORS.primary).fontSize(10).font('Helvetica')
       .text(label, 60, taskY + 6);
    doc.font('Helvetica-Bold')
       .text(String(value), 400, taskY + 6, { width: 130, align: 'right' });
    taskY += 22;
  });

  // ── FOOTER ────────────────────────────────────────────────
  const footerY = doc.page.height - 40;
  doc.rect(0, footerY, doc.page.width, 40).fill(COLORS.primary);
  doc.fillColor(COLORS.white)
     .fontSize(8)
     .font('Helvetica')
     .text(
       `ATMS — Automated Task Management System   |   ${project.name}   |   ${project.sprintName}   |   Confidential`,
       50, footerY + 14,
       { width: 495, align: 'center' }
     );

  doc.end();
  console.log(`\n✅ PDF report saved to: ${outputPath}`);
}


async function main() {
  console.log('\n📄 ATMS — PDF Report Generator\n');

  try {
    const data = await fetchReportData();
    const outputPath = path.join(__dirname, 'sprint-report.pdf');
    generatePDF(data, outputPath);
    console.log('\n Done! Open sprint-report.pdf in your project folder.');
  } catch (err) {
    console.error('\n Error:', err.message);
  }
}

main();