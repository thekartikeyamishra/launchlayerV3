"""v0.18 in a browser: contributions through the server, the check-back question, change log, limits, a lost database.
Start with an empty .localdata, LOCAL_STUDIO=1 and `npm run dev`."""
import asyncio, json, os, re, time
from playwright.async_api import async_playwright, expect

B = os.environ.get("BASE", "http://localhost:3000"); SHOTS = os.environ.get("SHOTS", "/tmp/shots"); os.makedirs(SHOTS, exist_ok=True); T = 20000
H = {"Authorization": "Bearer local-studio", "Content-Type": "application/json"}; problems, n = [], 0
def ok(t):
    global n; n += 1; print("PASS", t, flush=True)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"))
        c = await b.new_context(viewport={"width": 390, "height": 844}); await c.add_init_script("if(!localStorage.getItem('ll.consent.v1'))localStorage.setItem('ll.consent.v1','denied')")
        pg = await c.new_page(); pg.on("pageerror", lambda e: problems.append(str(e)[:300]))
        r = pg.request
        async def board(**k): return await r.post(B + "/api/board", headers=H, data=k)
        post = {"title": "Reads old paper bills", "description": "I have hundreds of paper bills and need totals.", "category": "Productivity", "budgetBand": "unspecified", "urgency": "exploring", "tags": []}
        cats = re.search(r"CATEGORIES = \[(.*?)\]", open("src/lib/categories.ts").read(), re.S).group(1); post["category"] = re.findall(r'"([^"]+)"', cats)[0]

        x = await r.post(B + "/api/board", data={"action": "post", "post": post}); assert x.status == 401; ok("a stranger cannot post")
        x = await board(action="post", post=post); assert x.status == 201, await x.text(); pid = (await x.json())["id"]
        a = [await (await board(action="vote", id=pid, on=True)).json() for _ in range(3)]; assert [v["count"] for v in a] == [1, 1, 1]; ok("three presses, one vote")
        for bad in [{"action": "vote", "id": "../x", "on": True}, {"action": "vote", "id": pid}, {"action": "hack"}, {"action": "save", "slug": "nope-nope", "on": True}, {"action": "comment", "id": pid, "body": ""}, {"action": "comment", "id": pid, "body": "x" * 3000}]: assert (await board(**bad)).status in (400, 404, 422), bad
        ok("damaged requests are refused")
        for _ in range(4): await board(action="post", post=post)
        x = await board(action="post", post=post); assert x.status == 429 and "midnight UTC" in await x.text(); ok("sixth request of the day is refused, with the reason")
        x = await r.post(B + "/api/ops/flag", headers=H, data={"id": "contributions", "on": False}); assert x.status == 200, await x.text()
        assert (await board(action="vote", id=pid, on=False)).status == 503; assert (await board(action="report", targetType="tool", targetPath="tools/canva", targetLabel="Canva", reason="price looks wrong")).status == 201
        assert (await r.post(B + "/api/community", headers=H, data={"action": "outcome", "slug": "canva", "answer": "yes"})).status == 503
        await r.post(B + "/api/ops/flag", headers=H, data={"id": "contributions", "on": True}); assert (await board(action="vote", id=pid, on=False)).status == 200; ok("emergency stop pauses writing at once, reports still work, and it comes back")

        # check-back, as someone who is not signed in
        await pg.goto(B); await pg.get_by_role("button", name="Make presentations").click(timeout=T)
        await pg.evaluate("document.querySelector('#quick-pick article a[target=_blank]').addEventListener('click', e => e.preventDefault())"); await pg.locator("#quick-pick article a[target=_blank]").click()
        m = json.loads(await pg.evaluate("localStorage.getItem('ll.checkback.v1')")); assert m["opened"][0]["task"] == "make-presentations", m
        await pg.reload(); await pg.wait_for_timeout(4000); ask = pg.get_by_role("region", name="A question about a tool you opened"); await expect(ask).to_have_count(0); ok("no question on the same day")
        age = "(() => { const m = JSON.parse(localStorage.getItem('ll.checkback.v1')); m.opened.forEach(o => o.at -= 20*3600e3); m.askedDay=''; localStorage.setItem('ll.checkback.v1', JSON.stringify(m)); })()"
        await pg.evaluate(age); await pg.goto(B + "/billing"); await pg.wait_for_timeout(4000); await expect(ask).to_have_count(0); ok("never asks while someone is paying")
        await pg.goto(B + "/tools"); await expect(ask).to_be_visible(timeout=T); await pg.screenshot(path=f"{SHOTS}/checkback.png")
        box = await ask.bounding_box(); assert box["x"] >= 0 and box["x"] + box["width"] <= 390 - 60, box
        await ask.get_by_role("button", name="No", exact=True).click(); await expect(ask.get_by_role("link", name="See what else does this job")).to_have_attribute("href", "/tasks/make-presentations"); await expect(ask.get_by_role("link", name="Join free")).to_be_visible(); await pg.screenshot(path=f"{SHOTS}/checkback-no.png")
        m = json.loads(await pg.evaluate("localStorage.getItem('ll.checkback.v1')")); assert m["waiting"] == [{"slug": m["waiting"][0]["slug"], "task": "make-presentations", "answer": "no"}]; await pg.reload(); await pg.wait_for_timeout(4000); await expect(ask).to_have_count(0); ok("one question, a useful next step, and the answer waits for sign-up")

        # results by job, shown from five answers
        db = ".localdata/db.json"; d = json.load(open(db)); d["toolOutcomes"] = {"gamma": {"slug": "gamma", "yes": 9, "partly": 1, "no": 2, "lastAt": "2026-12-30", "byTask": {"make-presentations": {"yes": 8, "partly": 1, "no": 1}}}, "canva": {"slug": "canva", "yes": 3, "partly": 0, "no": 0, "lastAt": "x", "byTask": {"make-presentations": {"yes": 3, "partly": 0, "no": 0}}}}
        d["toolWatch"] = {"gamma": {"slug": "gamma", "name": "Gamma", "since": "2026-12-01T03:30:00.000Z", "checkedAt": "2026-12-29T03:30:00.000Z", "okAt": "2026-12-29T03:30:00.000Z", "fails": 0, "movedTo": "", "seen": {"pricing": "freemium", "api": True, "openSource": False, "platforms": "Web"}, "log": [{"at": "2026-12-20T03:30:00.000Z", "kind": "pricing", "from": "free-trial", "to": "freemium"}]}}
        json.dump(d, open(db, "w"))
        await pg.goto(B + "/tools/gamma"); await expect(pg.get_by_text("80% of 10 people said yes")).to_be_visible(timeout=T); await expect(pg.get_by_text("29 December 2026")).to_be_visible(); await expect(pg.get_by_text("Pricing went from free trial, then paid to free plan and paid")).to_be_visible(); ok("tool page: results by job, last answer, dated change")
        await pg.goto(B + "/tasks/make-presentations"); await expect(pg.get_by_text("80% of 10")).to_be_visible(timeout=T); assert await pg.get_by_text("Not enough answers").count() >= 1; ok("guide: three answers are not shown as a score")
        assert "DID THE JOB FOR 9 OF 12" in await (await r.get(B + "/badge/gamma")).text(); assert "LISTED ON LAUNCHLAYER" in await (await r.get(B + "/badge/canva")).text(); ok("badge shows results only when there are enough")
        await pg.goto(B + "/changes"); await expect(pg.get_by_role("heading", name="20 December 2026")).to_be_visible(timeout=T); await pg.screenshot(path=f"{SHOTS}/changes.png", full_page=True); ok("change log")
        async def mcp(name, args): return (await (await r.post(B + "/api/mcp", data={"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": name, "arguments": args}})).json())["result"]["structuredContent"]
        t = await mcp("get_ai_tool", {"slug": "gamma"}); assert t["peopleSay"]["byJob"][0]["yes"] == 8 and t["siteLastAnswered"] and t["changes"]; assert (await mcp("recent_tool_changes", {}))["total"] == 1; ok("assistants get the same facts")
        for q in ["constructor", "__proto__", "%F0%9F%99%82", "a" * 3000, "%00"]: assert (await r.get(B + "/tools?q=" + q)).status == 200, q
        ok("strange searches never crash the page")

        # a maker's product: sent in, read by a person, found under its job, claimed
        async def api(path, body=None): return await (r.post(B + path, headers=H, data=body) if body else r.get(B + path, headers=H))
        form = {"name": "Bill Reader", "url": "https://billreader.example.net", "tagline": "Totals from a pile of paper bills", "description": "Photograph paper bills and get a spreadsheet with totals, dates and shops. For small shops.", "category": "productivity", "pricing": "free", "tasks": ["analyze-data"], "usesAi": False, "isMaker": True}
        assert (await api("/api/board", {"action": "submit", "tool": {**form, "tasks": []}})).status == 422; assert (await r.post(B + "/api/submissions", data={"id": "x", "approve": True})).status == 401
        assert (await api("/api/board", {"action": "submit", "tool": form})).status == 201; sid = (await (await api("/api/submissions")).json())["submissions"][0]["id"]
        await pg.goto(B + "/maker"); await expect(pg.get_by_text("A person is going to read it.")).to_be_visible(timeout=T)
        assert (await api("/api/submissions", {"id": sid, "approve": False})).status == 422; a = await api("/api/submissions", {"id": sid, "approve": True}); assert (await a.json())["slug"] == "bill-reader", await a.text(); assert (await api("/api/submissions", {"id": sid, "approve": True})).status == 409
        await pg.goto(B + "/tasks/analyze-data"); await expect(pg.locator("a[href='/tools/bill-reader']").first).to_be_visible(timeout=T); await pg.goto(B + "/tools/bill-reader"); await expect(pg.get_by_text("Uses AI", exact=True)).to_be_visible(timeout=T)
        await pg.goto(B + "/maker"); await pg.locator("section[aria-labelledby=sent]").get_by_role("button", name="Claim it").click(); await expect(pg.get_by_role("button", name="Check now")).to_be_visible(timeout=T); await pg.screenshot(path=f"{SHOTS}/maker-sent.png", full_page=True); ok("maker: sent, read, listed under its job, claimed")

        x = await r.post(B + "/api/me", headers=H, data={"action": "forget"}); assert x.status == 200, await x.text(); d = json.load(open(db)); assert all(v["authorName"] == "Former member" for v in d["demandPosts"].values()); ok("deleting an account removes the name from requests")
        await pg.set_viewport_size({"width": 1366, "height": 900}); await pg.goto(B + "/ops"); await expect(pg.get_by_text("The daily check has not run yet.")).to_be_visible(timeout=T); await pg.screenshot(path=f"{SHOTS}/ops-attention.png")
        x = await r.get(B + "/api/cron/publish", headers={"Authorization": "Bearer 0123456789abcdef0123"}, timeout=70000); j = await x.json(); assert x.status == 200 and "billing" in j and "watched" in j, j; h = await (await r.get(B + "/api/health")).json(); assert h["status"] == "ok", h; assert (await r.get(B + "/api/cron/publish", headers={"Authorization": "Bearer wrong"})).status == 401; ok("daily job runs each part, and says what failed")
        await b.close()
    print(f"{n} passed; page errors: {len(problems)}"); [print(x) for x in problems]; raise SystemExit(bool(problems))
asyncio.run(main())
