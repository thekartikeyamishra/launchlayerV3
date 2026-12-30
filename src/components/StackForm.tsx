// File: src/components/StackForm.tsx
// Purpose: Share a Stack — the AI tools you actually use for a job, how, and what changed.
// Reviewed by a moderator before it's public. Drafts autosave on this device.

"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { createStack } from "@/lib/community-client";
import { stackSchema } from "@/lib/stack-schema";
import { CIRCLE_CITIES } from "@/lib/stacks";
import { logEvent } from "@/lib/analytics";
import { useDraft } from "@/lib/useDraft";
import DraftNotice from "./DraftNotice";
import { Button, EmptyState, Field, LinkButton, Select, Skeleton, TextArea, TextInput } from "./ui";

type Form = { title: string; role: string; city: string; task: string; tools: string[]; steps: string; outcome: string; hoursSaved: string };
const EMPTY: Form = { title: "", role: "", city: "", task: "", tools: [], steps: "", outcome: "", hoursSaved: "" };
const isEmpty = (v: Form) => !v.title.trim() && !v.steps.trim() && !v.outcome.trim() && v.tools.length === 0;

export default function StackForm({ tools, tasks }: { tools: Array<{ slug: string; name: string }>; tasks: Array<{ slug: string; title: string }> }) {
  const { user, profile, loading } = useAuth();
  const [form, setForm] = useState<Form>(EMPTY);
  const [filter, setFilter] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [failure, setFailure] = useState("");
  const draft = useDraft("stack", form, setForm, isEmpty);

  const names = useMemo(() => new Map(tools.map((t) => [t.slug, t.name])), [tools]);
  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return (q ? tools.filter((t) => t.name.toLowerCase().includes(q)) : tools).slice(0, 40);
  }, [filter, tools]);

  if (loading) return <Skeleton className="h-96" />;
  if (!user) {
    return (
      <EmptyState
        title="Sign in to share your stack"
        body="Stacks are shown under your display name, so people can trust they come from a real person."
        action={<LinkButton href="/sign-in?next=/stacks/new">Sign in or create account</LinkButton>}
      />
    );
  }
  if (done) {
    return (
      <EmptyState
        title="Thanks — your stack is in review"
        body="A moderator checks every stack for real, specific detail before it goes public, usually within a few days. You'll find it on your stacks once approved."
        action={<LinkButton href="/stacks" variant="secondary">Browse stacks</LinkButton>}
      />
    );
  }

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const toggleTool = (slug: string) =>
    setForm((f) => ({ ...f, tools: f.tools.includes(slug) ? f.tools.filter((t) => t !== slug) : f.tools.length >= 6 ? f.tools : [...f.tools, slug] }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFailure("");
    const parsed = stackSchema.safeParse({ ...form, hoursSaved: Math.round(Number(form.hoursSaved || 0)) });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const i of parsed.error.issues) next[String(i.path[0])] ??= i.message;
      setErrors(next);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await createStack(user.uid, profile?.displayName ?? "Member", parsed.data);
      logEvent("stack.created.v1", { tools: parsed.data.tools.length });
      draft.clear();
      setDone(true);
    } catch (err) {
      setFailure(err instanceof Error ? err.message : "Your stack couldn't be sent. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="space-y-5 rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
      {draft.restored && <DraftNotice onKeep={draft.dismiss} onDiscard={() => { draft.clear(); setForm(EMPTY); }} />}
      <Field label="Name your stack" htmlFor="st-title" error={errors.title} hint="e.g. “How I run my café’s Instagram with 3 AI tools”">
        <TextInput id="st-title" value={form.title} onChange={set("title")} maxLength={100} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-3">
        <Field label="Who you are" htmlFor="st-role" error={errors.role} hint="e.g. Café owner, CA, teacher">
          <TextInput id="st-role" value={form.role} onChange={set("role")} maxLength={60} />
        </Field>
        <Field label="City (optional)" htmlFor="st-city">
          <TextInput id="st-city" list="st-cities" value={form.city} onChange={set("city")} maxLength={60} />
          <datalist id="st-cities">{CIRCLE_CITIES.map((c) => <option key={c} value={c} />)}</datalist>
        </Field>
        <Field label="Job it does" htmlFor="st-task">
          <Select id="st-task" value={form.task} onChange={set("task")}>
            <option value="">Choose…</option>
            {tasks.map((t) => <option key={t.slug} value={t.slug}>{t.title}</option>)}
          </Select>
        </Field>
      </div>
      <fieldset>
        <legend className="text-sm font-medium">Tools you actually use <span className="text-[var(--muted)]">({form.tools.length}/6)</span></legend>
        {errors.tools && <p role="alert" className="mt-1 text-xs font-medium text-red-700">{errors.tools}</p>}
        {form.tools.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {form.tools.map((t) => (
              <button key={t} type="button" onClick={() => toggleTool(t)} className="press rounded-full bg-[var(--trust)] px-3 py-1 text-xs font-semibold text-white">
                {names.get(t) ?? t} ✕
              </button>
            ))}
          </div>
        )}
        <div className="mt-2"><TextInput aria-label="Filter tools" placeholder="Type to find a tool…" value={filter} onChange={(e) => setFilter(e.target.value)} /></div>
        <div className="mt-2 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
          {shown.filter((t) => !form.tools.includes(t.slug)).map((t) => (
            <button key={t.slug} type="button" onClick={() => toggleTool(t.slug)} className="press rounded-full border border-[var(--line)] px-3 py-1 text-xs hover:border-[var(--trust)]">
              + {t.name}
            </button>
          ))}
        </div>
        <p className="mt-1 text-xs text-[var(--muted)]">Using a tool we don&apos;t list? <Link href="/submit" className="underline">Submit it</Link> and mention it in your steps.</p>
      </fieldset>
      <Field label="How you use them, step by step" htmlFor="st-steps" error={errors.steps} hint="Specifics help others copy it: prompts, settings, order, what you check by hand.">
        <TextArea id="st-steps" value={form.steps} onChange={set("steps")} maxLength={3000} className="min-h-40" />
      </Field>
      <div className="grid gap-5 sm:grid-cols-[1fr_180px]">
        <Field label="What changed for you" htmlFor="st-outcome" error={errors.outcome} hint="Be honest — “saves about 3 hours a week” beats “10x productivity”.">
          <TextInput id="st-outcome" value={form.outcome} onChange={set("outcome")} maxLength={300} />
        </Field>
        <Field label="Hours saved / week" htmlFor="st-hours" error={errors.hoursSaved}>
          <TextInput id="st-hours" type="number" inputMode="numeric" min={0} max={80} value={form.hoursSaved} onChange={set("hoursSaved")} />
        </Field>
      </div>
      {failure && <p role="alert" className="text-sm font-medium text-red-700">{failure}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy}>{busy ? "Sending…" : "Submit for review"}</Button>
        <p className="text-xs text-[var(--muted)]">Public under your display name once approved. No affiliate links or self-promotion — disclose if you work on a tool you list.</p>
      </div>
    </form>
  );
}
