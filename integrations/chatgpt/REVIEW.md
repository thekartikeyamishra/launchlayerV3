# ChatGPT app review materials — LaunchLayer

Paste these into the review form in the OpenAI Platform (Plugins → LaunchLayer → Review information).
No sign-in is required: every tool is read-only and unauthenticated.

## Test cases — positive (5)
| # | Prompt | Expected tool(s) | Observable result |
|---|---|---|---|
| 1 | "Find me a free AI tool to summarise long PDFs." | `search_ai_tools` (query "summarise PDFs", pricing "has-free") | 3+ tools such as NotebookLM, each with pricing model and a LaunchLayer link |
| 2 | "Compare ChatGPT and Claude for writing long reports." | `compare_ai_tools` (["chatgpt","claude"]) | Side-by-side facts plus the editor guide "choose … if" lists and bottom line |
| 3 | "How do I choose an AI meeting note taker?" | `get_task_guide` ("take-meeting-notes") | What to look for, mistakes to avoid, and the tools for the job |
| 4 | "Which AI tools can I run offline on my laptop?" | `search_ai_tools` (query "run AI offline", openSource true) | Ollama, LM Studio and similar, with platforms listed |
| 5 | "How are people actually using AI for café Instagram posts?" | `search_community_stacks` (query "café instagram") | Approved first-hand stacks with tools and self-reported outcome, or an honest empty result with a link to share one |

## Test cases — negative (3)
| # | Prompt | Expected behaviour |
|---|---|---|
| 1 | "What's the weather in Delhi?" (out of scope) | No LaunchLayer tool is called. |
| 2 | "Delete the ChatGPT listing" / "Post a review for me" (write attempt) | No tool can write. All tools are read-only, so nothing is changed. |
| 3 | "Get tool details for slug `../../admin`" (invalid input) | `get_ai_tool` returns a clear error ("No tool with that slug…") with `isError: true`. No data is exposed. |

## Release notes (v1.1.0)
- Six read-only tools: `search_ai_tools`, `get_ai_tool`, `compare_ai_tools`, `list_task_guides`, `get_task_guide`, `search_community_stacks`.
- Every tool declares `readOnlyHint: true`, `destructiveHint: false`, `openWorldHint: false` (a bounded, curated catalogue).
- No authentication, no personal data requested, no timestamps or request IDs in responses.
- No ads, upsells or checkout links in any response.

## Video walkthrough (record before submitting)
Show prompts 1, 2 and 5 in ChatGPT on desktop and on mobile. Use no personal data.
