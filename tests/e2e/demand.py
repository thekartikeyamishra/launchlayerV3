"""The demand board: gaps, needing something, sharing, and what each person sees. Needs LOCAL_STUDIO=1 and `npm run dev`."""
import asyncio, json, os, re
from playwright.async_api import async_playwright, expect
B = os.environ.get("BASE", "http://localhost:3000"); SHOTS = os.environ.get("SHOTS", "/tmp/shots"); os.makedirs(SHOTS, exist_ok=True); T = 20000
H = {"Authorization": "Bearer local-studio", "Content-Type": "application/json"}; problems, n = [], 0
G = "gap-design-graphics--open"; DB = ".localdata/db.json"
def ok(m):
    global n; n += 1; print("PASS", m)
def db(): return json.load(open(DB)) if os.path.exists(DB) else {}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome")); c = await b.new_context(viewport={"width": 1280, "height": 900}); await c.add_init_script("localStorage.setItem('ll.consent.v1','denied')")
        pg = await c.new_page(); pg.set_default_timeout(T); pg.on("pageerror", lambda e: problems.append(str(e))); r = c.request
        await pg.goto(B + "/demand"); await expect(pg.get_by_role("heading", name="Our list is missing these.")).to_be_visible(); await expect(pg.get_by_text("Nobody has asked for anything yet")).to_be_visible(); await expect(pg.get_by_text("1 of 5")).to_be_visible(); ok("empty board: five real gaps, and it says that nobody has asked")
        await pg.get_by_role("button", name="Not me").click(); await expect(pg.get_by_text("2 of 5")).to_be_visible(); await pg.get_by_role("button", name="I need this", exact=True).click(); await expect(pg.get_by_text("3 of 5")).to_be_visible(); await expect(pg.get_by_role("link", name="Join free and count my 1")).to_be_visible()
        assert not db().get("demandPosts"); ok("signed out: the tap is kept on the device and changes no public number")
        card = await pg.locator("article.deck-card").first.bounding_box(); await pg.mouse.move(card["x"] + 60, card["y"] + 90); await pg.mouse.down(); await pg.mouse.move(card["x"] + 100, card["y"] + 90, steps=4); await pg.mouse.up(); await pg.wait_for_timeout(400); await expect(pg.get_by_text("3 of 5")).to_be_visible()
        await pg.mouse.move(card["x"] + 60, card["y"] + 90); await pg.mouse.down(); await pg.mouse.move(card["x"] + 230, card["y"] + 95, steps=6); await pg.mouse.up(); await expect(pg.get_by_text("4 of 5")).to_be_visible(); ok("cards: a small nudge comes back, a real swipe counts")
        await pg.reload(); await expect(pg.get_by_role("link", name="Join free and count my 2")).to_be_visible(); await pg.get_by_role("link", name="Join free and count my 2").click(); await pg.wait_for_url(re.compile("sign-in")); await expect(pg.get_by_text("Only confirmed people are counted")).to_be_visible(); ok("answers survive a reload and lead to joining")

        async def board(body, h=H): return await r.post(B + "/api/board", headers=h, data=body)
        assert (await board({"action": "need", "id": G}, {"Content-Type": "application/json"})).status == 401; assert (await board({"action": "need", "id": "gap-nope--open"})).status == 404; assert (await board({"action": "need", "id": G, "from": "<script>"})).status in (400, 422)
        m = await (await board({"action": "need", "id": G})).json(); assert m["count"] == 1 and re.fullmatch("[a-f0-9]{12}", m["code"]), m; assert (await (await board({"action": "need", "id": G})).json())["count"] == 1; ok("a need is one real vote, however often it is sent")
        mine = await (await board({"action": "mine", "id": G})).json(); assert mine["voted"] and mine["brought"] == 0
        await pg.goto(B + f"/demand/{G}?from=abcdefabcdef"); await expect(pg.get_by_text("1 person needs this")).to_be_visible(); await expect(pg.get_by_role("button", name="I need this too")).to_be_visible(); assert "from=" not in pg.url; ok("a shared link greets the visitor, and the code leaves the address bar")
        og = await pg.locator('meta[property="og:image"]').get_attribute("content"); assert f"/api/og/need?id={G}" in og; x = await r.get(B + f"/api/og/need?id={G}"); assert x.status == 200 and x.headers["content-type"] == "image/png"; assert (await r.get(B + "/api/og/need?id=nope")).status == 404; ok("the link has its own picture with the real count")
        await pg.evaluate("window.open = u => { window.__o = u; return null }"); await pg.get_by_role("button", name="WhatsApp").click(); u = await pg.evaluate("window.__o"); assert u.startswith("https://wa.me/?text=") and "Do%20you%20need%20it%20too" in u, u; ok("WhatsApp opens with honest words")
        t = await (await r.get(B + f"/api/v1/demand/{G}")).json(); assert "votes" not in t and "local" not in json.dumps(t), t; ok("the public answer never says who voted")
        assert (await r.get(B + "/demand/gap-nope--open")).status == 404 and (await r.get(B + "/demand/nope")).status == 404; ok("unknown requests are a proper 404")
        await pg.goto(B + "/demand"); await expect(pg.get_by_role("heading", name="1 open request")).to_be_visible(); await pg.goto(B); s = pg.locator("section[aria-labelledby=demand-heading]"); await s.scroll_into_view_if_needed(); await expect(s.get_by_text("Most needed right now")).to_be_visible(); ok("the board and the home page show it")

        await pg.goto(B + "/demand/new"); await pg.fill("#title", "Read handwritten forms in Hindi"); await pg.fill("#description", "Forty forms a week. We type them in by hand today."); await pg.select_option("#category", index=3); await pg.get_by_role("button", name="Join free and post it").click(); await pg.wait_for_url(re.compile("sign-in")); await pg.goto(B + "/demand/new"); await expect(pg.locator("#title")).to_have_value("Read handwritten forms in Hindi"); ok("write a request first, join last, nothing is lost")
        d = db(); d["tools"] = {**d.get("tools", {}), "open-draw": {"name": "Open Draw", "url": "https://opendraw.example.net", "maker": "", "tagline": "Draw", "description": "Draw", "category": "design", "pricing": "free", "tasks": ["design-graphics"], "api": False, "openSource": True, "platforms": ["Web"], "pros": [], "cons": [], "bestFor": "", "reviewedAt": "2026-12-30"}}; json.dump(d, open(DB, "w"))
        x = await r.get(B + "/api/cron/publish", headers={"Authorization": "Bearer " + os.environ.get("CRON", "0123456789abcdef0123")}, timeout=70000); j = await x.json(); assert j["gaps"] == {"closed": [G], "told": 1}, j; await pg.goto(B + f"/demand/{G}"); await expect(pg.get_by_role("link", name="Open Draw")).to_be_visible(); assert (await board({"action": "need", "id": "gap-design-graphics--open"})).status == 200; ok("a new listing closes the gap, and the people who asked are told")

        for w, h in [(320, 640), (390, 844), (844, 390)]:
            await pg.set_viewport_size({"width": w, "height": h})
            for u in ["/demand", f"/demand/{G}", "/demand/new"]:
                await pg.goto(B + u); await pg.wait_for_timeout(500); assert await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), (w, u)
        ok("no sideways scrolling on small screens")
        c2 = await b.new_context(reduced_motion="reduce"); q = await c2.new_page(); await q.goto(B + f"/demand/{G}"); assert await q.locator(".lamp-on").first.evaluate("e => getComputedStyle(e).animationName") == "none"; ok("no movement for people who ask for none")
        await b.close()
    print(f"{n} passed; page errors: {len(problems)}"); [print(x) for x in problems]; raise SystemExit(bool(problems))
asyncio.run(main())
