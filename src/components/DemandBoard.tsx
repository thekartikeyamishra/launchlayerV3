"use client";
// File: src/components/DemandBoard.tsx
// Purpose: The requests, with search, filter and order. Everyone reads one shared copy, so the board
// costs the same for ten visitors and ten thousand.
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button, EmptyState, LinkButton, Select, TextInput } from "@/components/ui";
import { logEvent } from "@/lib/analytics";
import { CATEGORIES } from "@/lib/categories";
import { fetchPostsForSearch, searchPosts } from "@/lib/demand-search";
import type { DemandPost } from "@/lib/types";
import DemandCard from "./DemandCard";

const PAGE = 20;

export default function DemandBoard({ initial }: { initial: DemandPost[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const category = params.get("category") ?? "";
  const sort = params.get("sort") === "new" ? "new" : "trending";
  const [posts, setPosts] = useState(initial);
  const [term, setTerm] = useState("");
  const [shown, setShown] = useState(PAGE);

  // The page may be a few minutes old. If the newer copy cannot be reached, the one we have stays.
  useEffect(() => { logEvent("page.viewed.v1", { page: "demand_board" }); void fetchPostsForSearch().then((p) => { if (p.length) setPosts(p); }).catch(() => undefined); }, []);

  const q = term.trim();
  const list = useMemo(() => {
    const found = q.length > 1 ? searchPosts(posts, q) : posts;
    const kept = category ? found.filter((p) => p.category === category) : found;
    if (q.length > 1) return kept;
    return [...kept].sort((a, b) => (sort === "new" ? 0 : b.voteCount - a.voteCount) || (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
  }, [posts, q, category, sort]);
  const set = (key: string, value: string) => { const n = new URLSearchParams(params.toString()); if (value) n.set(key, value); else n.delete(key); setShown(PAGE); router.replace(`/demand${n.size ? `?${n}` : ""}`, { scroll: false }); };

  if (!posts.length) return (
    <EmptyState title="Nobody has asked for anything yet" body="This is a new board and we will not fill it with made-up requests. Say what you could not find, or say yes to one of the five cards." action={<LinkButton href="/demand/new">Ask for something</LinkButton>} />
  );
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-bold">{posts.length} open {posts.length === 1 ? "request" : "requests"}</h2>
        {posts.length > 5 && <div className="flex flex-wrap gap-3">
          <div className="w-full sm:w-64"><label htmlFor="board-search" className="sr-only">Search requests</label><TextInput id="board-search" type="search" placeholder="Search requests" value={term} onChange={(e) => { setTerm(e.target.value); setShown(PAGE); }} /></div>
          <div className="w-52"><label htmlFor="filter-category" className="sr-only">Filter by category</label><Select id="filter-category" value={category} onChange={(e) => set("category", e.target.value)}><option value="">All categories</option>{CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</Select></div>
          <div className="w-36"><label htmlFor="sort" className="sr-only">Sort</label><Select id="sort" value={sort} onChange={(e) => set("sort", e.target.value)}><option value="trending">Most needed</option><option value="new">Newest</option></Select></div>
        </div>}
      </div>
      {list.length === 0 ? <EmptyState title={q ? `Nobody has asked for “${q}” yet` : `No requests in ${category} yet`} body="You can be the first. It takes about a minute." action={<LinkButton href={`/demand/new${q ? `?title=${encodeURIComponent(q.slice(0, 120))}` : ""}`}>Ask for it</LinkButton>} />
        : <div className="space-y-3">{list.slice(0, shown).map((p) => <DemandCard key={p.id} post={p} />)}</div>}
      {list.length > shown && <div className="flex justify-center"><Button variant="secondary" onClick={() => setShown(shown + PAGE)}>Show more</Button></div>}
    </div>
  );
}
