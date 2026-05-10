# 🤖 ATMS-OpenClaw — Autonomous Task Management System

> An AI-powered project management agent that connects **Notion**, **Groq LLM**, and **email automation** to autonomously assign tasks, send reminders, and generate sprint reports — all from the CLI.

---

## 📌 Overview

ATMS-OpenClaw is a Node.js automation agent designed for agile teams. It eliminates manual project management overhead by using a Groq-powered LLM to intelligently assign tasks from your Notion database, schedule reminders via cron jobs, notify team members by email, and generate polished PDF sprint reports — without any manual intervention.

---

## ✨ Features

| Feature | Description |
|---|---|
| 🧠 **AI Task Assignment** | Uses Groq LLM to analyze unassigned tasks and assign them to the right team member |
| 🔔 **Automated Reminders** | Sends scheduled email reminders for upcoming or overdue tasks via node-cron |
| 📧 **Email Notifications** | Notifies team members about assignments and deadlines using Nodemailer |
| 📄 **PDF Sprint Reports** | Generates clean sprint summary PDFs using PDFKit |
| ✅ **Task Approval** | Approve task completions directly from the CLI |
| 🗃️ **Notion Integration** | Reads and writes task data to/from a Notion database in real time |

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js |
| AI / LLM | [Groq SDK](https://console.groq.com/) (Mixtral / LLaMA inference) |
| Project Database | [Notion API](https://developers.notion.com/) |
| Scheduling | [node-cron](https://www.npmjs.com/package/node-cron) |
| Email | [Nodemailer](https://nodemailer.com/) |
| PDF Generation | [PDFKit](https://pdfkit.org/) |
| Config | dotenv |

---

## 📁 Project Structure

```
Project_Management_Agent/
├── index.js            # CLI entry point — routes commands to modules
├── generateReport.js   # Sprint report generator → outputs sprint-report.pdf
├── setup-demo.js       # Seed demo tasks into Notion for testing
├── test.js             # Test suite
├── sprint-report.pdf   # Sample generated report output
├── src/                # Core agent modules (assignment, reminder, approval logic)
├── package.json
├── .gitignore
└── .env                # Your secrets (not committed)
```

---

## ⚙️ Setup & Installation

### 1. Clone the repo

```bash
git clone https://github.com/Adhavan07/Project_Management_Agent.git
cd Project_Management_Agent
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file in the root directory:

```env
# Notion
NOTION_API_KEY=your_notion_integration_token
NOTION_DATABASE_ID=your_notion_database_id

# Groq
GROQ_API_KEY=your_groq_api_key

# Email (Nodemailer)
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your_email@gmail.com
EMAIL_PASS=your_app_password

# Cron schedule (optional override)
REMINDER_CRON=0 9 * * *   # Default: 9 AM daily
```

### 4. Set up your Notion database

Your Notion database should have the following properties:

| Property | Type | Description |
|---|---|---|
| `Task Name` | Title | Name of the task |
| `Status` | Select | `Not Started`, `In Progress`, `Done` |
| `Assignee` | Email | Team member's email |
| `Due Date` | Date | Task deadline |
| `Priority` | Select | `High`, `Medium`, `Low` |

### 5. (Optional) Seed demo data

```bash
node setup-demo.js
```

---

## 🚀 Usage

### Start the agent

```bash
npm start
```

### AI Task Assignment

Analyzes unassigned tasks in Notion and uses Groq LLM to assign them intelligently based on priority, workload, and due dates.

```bash
npm run assign
```

### Send Reminders

Triggers email reminders to all team members with pending tasks.

```bash
npm run remind
```

### Generate Sprint Report

Produces a PDF sprint summary report (`sprint-report.pdf`) in the project root.

```bash
npm run report
```

### Approve Tasks

Marks selected tasks as approved in the Notion database.

```bash
npm run approve
```

---

## 🔄 How It Works

```
┌─────────────────────────────────────────────────────────────┐
│                        Notion Database                       │
│              (Tasks, Assignees, Status, Due Dates)           │
└──────────────────────────┬──────────────────────────────────┘
                           │
                     index.js (CLI)
                           │
         ┌─────────────────┼──────────────────┐
         │                 │                  │
    Groq LLM          node-cron          PDFKit
  (AI Assignment)    (Scheduling)    (Report Generation)
         │                 │                  │
    Assigns tasks    Fires reminders    sprint-report.pdf
         │                 │
         └────────┬────────┘
                  │
            Nodemailer
          (Email Notifications)
                  │
         Team Members' Inboxes
```

---

## 📊 Sample Sprint Report

The generated `sprint-report.pdf` includes:

- Sprint summary (total tasks, completion rate)
- Task breakdown by status (`Done`, `In Progress`, `Not Started`)
- Assignee-wise workload distribution
- Overdue task highlights
- AI-generated sprint health summary

---

## 🧪 Running Tests

```bash
node test.js
```

---

## 🔐 Security Notes

- Never commit your `.env` file — it's already in `.gitignore`
- Use Gmail App Passwords (not your main password) for Nodemailer
- Scope your Notion integration token to only the required database

---

## 🧩 Extending the Agent

Some ideas to build on top of this:

- **Slack notifications** — replace/augment Nodemailer with Slack Webhooks
- **Dashboard UI** — add a React frontend to visualize task data
- **Multi-database support** — support multiple Notion workspaces
- **GitHub Issues sync** — mirror tasks between Notion and GitHub Issues
- **LangChain integration** — add memory and multi-step reasoning to the AI assignment logic

---
