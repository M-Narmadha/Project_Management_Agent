
const taskAnalyzer    = require('./src/taskAnalyzer');
const reminderService = require('./src/reminderService');
const reportGenerator = require('./src/reportGenerator');
const approvalService = require('./src/approvalService');

const command = process.argv[2]; // e.g. "assignAI"

async function main() {
  console.log(`\n ATMS — OpenClaw Integration`);
  console.log(`   Command: ${command || '(none)'}`);
  console.log(`   Time: ${new Date().toLocaleString()}\n`);

  switch (command) {

  
    case 'assignAI': {
      const result = await taskAnalyzer.run();
     
      console.log(`\n OPENCLAW REPLY:\n${result.message}`);
      console.log('Next step: Run "node index.js approve" to route goals for approval.');
      break;
    }

  
    case 'remind': {
      reminderService.startScheduler();
     
      break;
    }

   
    case 'report': {
      const result = await reportGenerator.run();
      console.log(`\n📤 OPENCLAW REPLY:\n${result.message}`);
      console.log('Sprint reports have been written to your Notion Sprint Reports database.');
      break;
    }

  
    case 'approve': {
      const result = await approvalService.run();
      console.log(`\n📤 OPENCLAW REPLY:\n${result.message}`);
      break;
    }

 
    default: {
      console.log('ATMS Commands:');
      console.log('  node index.js assignAI  — Analyze projects and assign tasks');
      console.log('  node index.js remind    — Start daily reminder scheduler');
      console.log('  node index.js report    — Generate sprint reports');
      console.log('  node index.js approve   — Route goals for approval');
      console.log('\nOpenClaw integration: see openclaw-workspace/ folder');
      process.exit(0);
    }
  }
}

main().catch(err => {
  console.error(`\n FATAL ERROR: ${err.message}`);
  console.error('Stack:', err.stack);
  process.exit(1);
});