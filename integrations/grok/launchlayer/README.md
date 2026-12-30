# LaunchLayer plugin for Grok

Find the right AI tool for any task from inside Grok, using [LaunchLayer](https://launchlayer.me)'s
hand-reviewed directory, task guides and first-hand community stacks.

## What it ships

| Component | Details |
|---|---|
| MCP server | `launchlayer` — remote, Streamable HTTP, `https://launchlayer.me/api/mcp` |
| Skill | `skills/launchlayer/SKILL.md` — how to use the tools and answer honestly |

No hooks, commands, scripts or local executables.

## Network endpoints and credentials

- Calls only `https://launchlayer.me/api/mcp`.
- **No credentials.** Read-only and anonymous — no account, API key or OAuth.
- No telemetry. The server keeps only standard request logs and rate-limits abusive traffic.

## Tools

`search_ai_tools`, `get_ai_tool`, `compare_ai_tools`, `list_task_guides`, `get_task_guide`, `search_community_stacks`
— all read-only (`readOnlyHint: true`).

## Use without the plugin

- **grok.com:** Connectors → New Connector → Custom → `https://launchlayer.me/api/mcp`
- **Any MCP client:** add an HTTP MCP server with the same URL.

## License

The files in this plugin folder are MIT-licensed. The LaunchLayer service, site and data are
proprietary and governed by the [Terms of Service](https://launchlayer.me/legal/terms).

Support: https://launchlayer.me/contact
