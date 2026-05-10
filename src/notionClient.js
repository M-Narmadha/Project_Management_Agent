require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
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

module.exports = { notion, DB };