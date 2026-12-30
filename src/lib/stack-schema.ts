// File: src/lib/stack-schema.ts
// Purpose: What a community Stack must contain. Used by the form and checked again on the server.
import { z } from "zod";

export const stackSchema = z.object({
  title: z.string().trim().min(8, "Give it a clear name (at least 8 characters).").max(100),
  role: z.string().trim().min(2, "Say what you do, for example “café owner”.").max(60),
  city: z.string().trim().max(60).default(""),
  task: z.string().trim().max(60).default(""),
  tools: z.array(z.string().regex(/^[a-z0-9-]{1,90}$/)).min(1, "Choose at least one tool.").max(6),
  steps: z.string().trim().min(60, "Describe the steps in at least 60 characters.").max(3000),
  outcome: z.string().trim().min(15, "Say what changed (at least 15 characters).").max(300),
  hoursSaved: z.number().int().min(0).max(60, "Enter hours a week, up to 60."),
});
export type StackInput = z.infer<typeof stackSchema>;
