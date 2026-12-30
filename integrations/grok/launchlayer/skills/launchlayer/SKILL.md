---
name: launchlayer
description: >-
  Find the right AI tool for a task with LaunchLayer (launchlayer.me): hand-reviewed
  listings with pricing model, API availability, strengths and limits, task guides,
  head-to-head comparisons, and first-hand community stacks showing how real people
  use AI in their work. Use whenever "LaunchLayer" or launchlayer.me comes up, or the
  user asks LaunchLayer which AI tool to use.
---

# LaunchLayer

LaunchLayer is an independent AI tools directory. The `launchlayer` MCP server bundled
with this plugin is read-only and needs no account or key.

## Tools

- `search_ai_tools` — search by task in plain language, e.g. "summarise PDFs", "Hindi voiceover".
  Optional filters: `category`, `pricing` (`has-free` = free or free plan), `api`, `openSource`.
- `get_ai_tool` — full listing for one tool by `slug`.
- `compare_ai_tools` — 2–4 tool slugs side by side; includes the editor's "choose … if" guide when one exists.
- `list_task_guides` / `get_task_guide` — how to choose for a job, mistakes to avoid, and the tools.
- `search_community_stacks` — first-hand workflows from real people, with self-reported outcomes.

## How to answer

1. Search first. For "X vs Y" questions use `compare_ai_tools` and lead with its editor guide. Don't recommend from memory when LaunchLayer has a listing.
2. Give the **pricing model** (Free, Free plan + paid, Paid, Free trial), not prices. Prices change;
   tell the user to confirm current pricing on the official site.
3. Mention at least one limit for each tool you recommend.
4. Link `launchLayerUrl` for details and reviews.
5. When stacks exist for the job, cite one as an example of real use, and say the outcome is
   self-reported.
6. If nothing matches, say so and share `noMatch.postRequestUrl` so the user can request the tool.
