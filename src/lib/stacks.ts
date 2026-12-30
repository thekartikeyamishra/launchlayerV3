// File: src/lib/stacks.ts
// Purpose: Community "Stacks" — real AI workflows from real people, each with a stated outcome.
// Shared by server and client (no Firebase imports).

export interface Stack {
  id: string;
  authorId: string;
  authorName: string;
  title: string;
  role: string;
  city: string;
  task: string;
  tools: string[];
  steps: string;
  outcome: string;
  hoursSaved: number;
  helpfulCount: number;
  status: "pending" | "approved" | "rejected";
  createdAt: string | null;
  /** When a moderator approved it (falls back to createdAt). */
  approvedAt?: string | null;
}

/** Cities for Circles (in-person chapters). India-first, plus the largest global AI hubs. */
export const CIRCLE_CITIES = [
  "Bengaluru", "Delhi NCR", "Mumbai", "Hyderabad", "Pune", "Chennai", "Kolkata", "Ahmedabad", "Jaipur",
  "Lucknow", "Prayagraj", "Indore", "Kochi", "Chandigarh", "Dubai", "Singapore", "London", "San Francisco",
  "New York", "Toronto", "Berlin", "Sydney",
] as const;

export const citySlug = (c: string) => c.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

export const CIRCLE_ROLES = [
  { id: "learner", label: "I want to learn and use AI tools" },
  { id: "business", label: "I run a business and want help setting AI up" },
  { id: "builder", label: "I build AI tools" },
  { id: "host", label: "I'd like to host or co-organise in my city" },
] as const;
