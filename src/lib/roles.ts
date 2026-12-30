// File: src/lib/roles.ts
// Purpose: Staff roles and what each may do. The browser uses this to hide controls. The real locks are
// firestore.rules (client data) and lib/server/api.ts (studio routes, which also use can()).

export const STAFF_ROLES = ["superadmin", "admin", "manager", "finance", "community", "moderator", "support", "developer", "analyst", "editor"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const ROLE_INFO: Record<StaffRole, { label: string; summary: string }> = {
  superadmin: { label: "Super admin", summary: "Everything, including the team" },
  admin: { label: "Company admin", summary: "Everything except managing the team" },
  manager: { label: "Platform manager", summary: "Users, listings, sponsors, moderation and support" },
  finance: { label: "Finance manager", summary: "Payments, refunds and costs" },
  community: { label: "Community manager", summary: "Moderation, users and support" },
  moderator: { label: "Moderator", summary: "Reports, reviews, comments, demand posts, submissions" },
  support: { label: "Customer support", summary: "Tickets, plus read-only users and payments" },
  developer: { label: "Developer", summary: "Health checks, errors and feature switches" },
  analyst: { label: "Analyst", summary: "Read-only business and search figures" },
  editor: { label: "Listing and content editor", summary: "Listings, submissions, articles and publishing" },
};

export type Permission =
  // Older /admin screens, which firestore.rules also enforces for the five original roles
  | "dashboard" | "submissions" | "reports" | "creators" | "users" | "team"
  // Studio
  | "content" | "publish" | "seo" | "platform"
  // Operations
  | "ops" | "people.view" | "people.manage" | "listings" | "sponsors" | "moderation" | "support" | "billing.view" | "billing.refund" | "costs" | "flags" | "dev" | "audit" | "team.manage";

const OPS_ADMIN: Permission[] = ["ops", "people.view", "people.manage", "listings", "sponsors", "moderation", "support", "billing.view", "billing.refund", "costs", "flags", "dev", "audit"];
const GRANTS: Record<StaffRole, Permission[]> = {
  superadmin: ["dashboard", "submissions", "reports", "creators", "users", "team", "content", "publish", "seo", "platform", ...OPS_ADMIN, "team.manage"],
  admin: ["dashboard", "submissions", "reports", "creators", "users", "content", "publish", "seo", "platform", ...OPS_ADMIN],
  manager: ["ops", "people.view", "people.manage", "listings", "sponsors", "moderation", "support", "seo", "audit"],
  finance: ["ops", "people.view", "billing.view", "billing.refund", "costs"],
  community: ["ops", "people.view", "people.manage", "moderation", "support"],
  moderator: ["dashboard", "submissions", "reports", "ops", "people.view", "moderation"],
  support: ["ops", "people.view", "billing.view", "support"],
  developer: ["ops", "dev", "flags"],
  analyst: ["dashboard", "seo", "ops"],
  editor: ["dashboard", "submissions", "content", "publish", "seo", "ops", "listings"],
};

export function can(role: StaffRole | null, p: Permission): boolean {
  return role !== null && GRANTS[role].includes(p);
}

export function asRole(v: unknown): StaffRole | null {
  return typeof v === "string" && (STAFF_ROLES as readonly string[]).includes(v) ? (v as StaffRole) : null;
}
