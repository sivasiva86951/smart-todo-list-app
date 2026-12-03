# SmartTodo MCP Server

Use this MCP server to create SmartTodo tasks directly from natural-language prompts like:
- `"Client meeting Eve 6 Pm"` → schedules task at 6:00 PM with **1 hour before (5:00 PM)** and **30 min before (5:30 PM)** reminders.
- `"Daily standup 9:30 AM"` → schedules a **daily** task with automatic pre-meeting reminders.

## Add to MCP Config (`mcp_config.json`)
```json
{
  "mcpServers": {
    "smarttodo": {
      "command": "node",
      "args": ["d:/siva/To_Do_List_App/mcp-server/index.mjs"],
      "env": {
        "SMARTTODO_API_URL": "https://remindly-todo-app.vercel.app"
      }
    }
  }
}
```
