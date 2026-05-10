require('dotenv').config();
const { Client } = require('@notionhq/client');
const notion = new Client({ auth: process.env.NOTION_TOKEN });

async function check() {
  console.log('\n📋 TEAM MEMBERS columns:');
  const tm = await notion.databases.retrieve({ database_id: process.env.NOTION_TEAM_MEMBERS_DB });
  Object.keys(tm.properties).forEach(k => console.log(`  "${k}" → ${tm.properties[k].type}`));
}

check().catch(err => console.error('Error:', err.message));