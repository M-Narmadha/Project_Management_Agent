// ════════════════════════════════════════════════════════════
// setup-demo.js
// ════════════════════════════════════════════════════════════
// COMPLETE DEMO SETUP — runs everything end to end
// 
// STEP 1: Adds 5 dummy team members to Notion
// STEP 2: Adds 1 demo project with full description
// STEP 3: Runs AI task analysis → creates goals + tasks
// STEP 4: Runs approval routing → creates approval records
// STEP 5: Shows summary of everything created
// ════════════════════════════════════════════════════════════

require('dotenv').config();
const { Client } = require('@notionhq/client');

const notion = new Client({ auth: process.env.NOTION_TOKEN });

const DB = {
  teamMembers:   process.env.NOTION_TEAM_MEMBERS_DB,
  projects:      process.env.NOTION_PROJECTS_DB,
  goals:         process.env.NOTION_GOALS_DB,
  tasks:         process.env.NOTION_TASKS_DB,
  timeLogs:      process.env.NOTION_TIMELOG_DB,
  approvals:     process.env.NOTION_APPROVALS_DB,
  sprintReports: process.env.NOTION_SPRINT_REPORTS_DB,
};

// ── Dummy Team Members ────────────────────────────────────────
const TEAM = [
  {
    name:           'Arjun Sharma',
    email:          'arjun@company.com',
    role:           'Project Manager',
    hierarchyLevel: 1,
    employeeId:     1001,
    department:     'Engineering',
    reportsTo:      null,
  },
  {
    name:           'Priya Nair',
    email:          'priya@company.com',
    role:           'Senior Developer',
    hierarchyLevel: 2,
    employeeId:     1002,
    department:     'Engineering',
    reportsTo:      'Arjun Sharma',
  },
  {
    name:           'Rahul Kumar',
    email:          'rahul@company.com',
    role:           'Developer',
    hierarchyLevel: 3,
    employeeId:     1003,
    department:     'Engineering',
    reportsTo:      'Priya Nair',
  },
  {
    name:           'Sneha Reddy',
    email:          'sneha@company.com',
    role:           'QA Engineer',
    hierarchyLevel: 3,
    employeeId:     1004,
    department:     'Quality',
    reportsTo:      'Priya Nair',
  },
  {
    name:           'Karthik Menon',
    email:          'karthik@company.com',
    role:           'UI Designer',
    hierarchyLevel: 3,
    employeeId:     1005,
    department:     'Design',
    reportsTo:      'Arjun Sharma',
  },
];

// ── Demo Project ──────────────────────────────────────────────
const PROJECT = {
  name:        'E-Commerce Mobile App',
  sprintName:  'Sprint 1',
  sprintNo:    1,
  startDate:   '2026-05-05',
  endDate:     '2026-05-30',
  description: `Build a complete e-commerce mobile app with the following features:
1. User registration and login with JWT authentication
2. Product catalog with search and filter functionality  
3. Shopping cart and wishlist management
4. Checkout with payment gateway integration (Razorpay)
5. Order tracking and history
6. Admin dashboard for product and order management
7. Push notifications for order updates
8. UI design with modern mobile-first approach

Tech Stack: React Native frontend, Node.js backend, PostgreSQL database.
Team has a Project Manager, Senior Developer, Developer, QA Engineer and UI Designer.
Timeline: 4 weeks sprint.`
};


// ════════════════════════════════════════════════════════════
// STEP 1: Create Team Members in Notion
// ════════════════════════════════════════════════════════════
async function createTeamMembers() {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('👥 STEP 1: Creating team members in Notion...');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  const createdMembers = {};

  // First pass — create all members without reportsTo
  for (const member of TEAM) {
    try {
      const res = await notion.pages.create({
        parent: { database_id: DB.teamMembers },
        properties: {
          'Name':            { title:    [{ text: { content: member.name } }] },
          'Email':           { email:    member.email },
          'Role':            { select:   { name: member.role } },
          'Hierarchy Level': { number:   member.hierarchyLevel },
          'Employee ID':     { rich_text:[{ text: { content: String(member.employeeId) } }] },
          'Active':          { checkbox: true },
        }
      });

      createdMembers[member.name] = res.id;
      console.log(`  ✅ Created: ${member.name} (${member.role})`);
    } catch (err) {
      console.error(`  ❌ Failed to create ${member.name}: ${err.message}`);
    }
  }

  // Second pass — set reportsTo relations
  console.log('\n  🔗 Setting up hierarchy (Report to)...');
  for (const member of TEAM) {
    if (!member.reportsTo) continue;
    const managerId = createdMembers[member.reportsTo];
    const memberId  = createdMembers[member.name];
    if (!managerId || !memberId) continue;

    try {
      await notion.pages.update({
        page_id: memberId,
        properties: {
          'Report to': { relation: [{ id: managerId }] }
        }
      });
      console.log(`  ✅ ${member.name} → reports to → ${member.reportsTo}`);
    } catch (err) {
      console.error(`  ❌ Failed to set manager for ${member.name}: ${err.message}`);
    }
  }

  console.log(`\n✅ Team setup complete! ${Object.keys(createdMembers).length} members created.`);
  return createdMembers;
}


// ════════════════════════════════════════════════════════════
// STEP 2: Create Demo Project in Notion
// ════════════════════════════════════════════════════════════
async function createDemoProject() {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('🚀 STEP 2: Creating demo project in Notion...');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  const res = await notion.pages.create({
    parent: { database_id: DB.projects },
    properties: {
      'Project Name':   { title:    [{ text: { content: PROJECT.name } }] },
      'Sprint Name':    { rich_text:[{ text: { content: PROJECT.sprintName } }] },
      'Sprint Number':  { number:   PROJECT.sprintNo },
      'Status':         { select:   { name: 'Planning' } },
      'Start Date':     { date:     { start: PROJECT.startDate } },
      'End Date':       { date:     { start: PROJECT.endDate   } },
      'Source':         { select:   { name: 'Manual' } },
    },
  
  });

  console.log(`  ✅ Project created: "${PROJECT.name}"`);
  console.log(`  ✅ Status: Planning`);
  console.log(`  ✅ Sprint: ${PROJECT.sprintName}`);
  console.log(`  ✅ Timeline: ${PROJECT.startDate} to ${PROJECT.endDate}`);

  return res.id;
}


// ════════════════════════════════════════════════════════════
// STEP 3: Run AI Task Analysis
// ════════════════════════════════════════════════════════════
async function runTaskAnalysis() {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('🤖 STEP 3: Running AI task analysis...');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  const taskAnalyzer = require('./src/taskAnalyzer');
  const result = await taskAnalyzer.run();
  return result;
}


// ════════════════════════════════════════════════════════════
// STEP 4: Run Approval Routing
// ════════════════════════════════════════════════════════════
async function runApprovals() {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('✅ STEP 4: Routing goals for approval...');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  const approvalService = require('./src/approvalService');
  const result = await approvalService.run();
  return result;
}



async function showSummary() {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📊 STEP 5: Final Summary');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  // Count all records
  const [members, projects, goals, tasks, approvals] = await Promise.all([
    notion.databases.query({ database_id: DB.teamMembers }),
    notion.databases.query({ database_id: DB.projects }),
    notion.databases.query({ database_id: DB.goals }),
    notion.databases.query({ database_id: DB.tasks }),
    notion.databases.query({ database_id: DB.approvals }),
  ]);

  console.log('  📋 NOTION DATABASE SUMMARY:');
  console.log(`  👥 Team Members:  ${members.results.length}`);
  console.log(`  🚀 Projects:      ${projects.results.length}`);
  console.log(`  🎯 Goals:         ${goals.results.length}`);
  console.log(`  ✅ Tasks:         ${tasks.results.length}`);
  console.log(`  🔐 Approvals:     ${approvals.results.length}`);

  console.log('\n  📋 GOALS CREATED:');
  goals.results.forEach(g => {
    const name = g.properties['Goal Name']?.title[0]?.plain_text || 'N/A';
    const status = g.properties['Status']?.select?.name || 'N/A';
    const approval = g.properties['Approval Status']?.select?.name || 'N/A';
    console.log(`    • ${name} | Status: ${status} | Approval: ${approval}`);
  });

  console.log('\n  📋 TASKS CREATED:');
  tasks.results.forEach(t => {
    const name = t.properties['Task Name']?.title[0]?.plain_text || 'N/A';
    const status = t.properties['Status']?.select?.name || 'N/A';
    console.log(`    • ${name} | ${status}`);
  });

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('🎉 DEMO SETUP COMPLETE!');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('\n  Next steps:');
  console.log('  1. Open Notion and check all databases');
  console.log('  2. Run: node index.js remind  (test reminders)');
  console.log('  3. Run: node index.js report  (generate sprint report)');
  console.log('\n  Automatic schedules:');
  console.log('  ⏰ Every day 9AM  → reminders sent automatically');
  console.log('  📊 Every Friday 6PM → sprint report generated automatically');
}


// ════════════════════════════════════════════════════════════
// MAIN — runs all steps in order
// ════════════════════════════════════════════════════════════
async function main() {
  console.log('\n🦞 ATMS — Complete Demo Setup');
  console.log('════════════════════════════════════════');
  console.log('This will set up your entire system with');
  console.log('dummy data and run the full orchestration.');
  console.log('════════════════════════════════════════');

  try {
    // Step 1: Create team
    await createTeamMembers();

    // Wait 2 seconds for Notion to process
    await new Promise(r => setTimeout(r, 2000));

    // Step 2: Create project
    await createDemoProject();

    // Wait 2 seconds
    await new Promise(r => setTimeout(r, 2000));

    // Step 3: AI analysis → goals + tasks
    await runTaskAnalysis();

    // Wait 2 seconds
    await new Promise(r => setTimeout(r, 2000));

    // Step 4: Approval routing
    await runApprovals();

    // Wait 2 seconds
    await new Promise(r => setTimeout(r, 2000));

    // Step 5: Summary
    await showSummary();

  } catch (err) {
    console.error('\n❌ FATAL ERROR:', err.message);
    console.error('Stack:', err.stack);
  }
}

main();