"""Browser test of the v0.16 journeys. Start with an empty .localdata, LOCAL_STUDIO=1 and `npm run dev`."""
import asyncio, os, re
from playwright.async_api import async_playwright, expect

B = os.environ.get("BASE", "http://localhost:3000"); SHOTS = os.environ.get("SHOTS", "/tmp/shots"); os.makedirs(SHOTS, exist_ok=True)
T = 20000
problems, n = [], 0
def ok(t):
    global n; n += 1; print("PASS", t, flush=True)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        async def ctx(**k):
            c = await b.new_context(**{"viewport": {"width": 1366, "height": 900}, "permissions": ["clipboard-read", "clipboard-write"], **k}); await c.add_init_script("if(!localStorage.getItem('ll.consent.v1'))localStorage.setItem('ll.consent.v1','denied')")
            pg = await c.new_page()
            pg.on("pageerror", lambda e: problems.append((pg.url, str(e)[:300])))
            pg.on("console", lambda m: problems.append((pg.url, m.text[:300])) if m.type == "error" and not re.search("404|401|402|ERR_|caret-color|Firestore", m.text) else None)
            return c, pg
        c, pg = await ctx()

        await pg.goto(B); await pg.get_by_role("button", name="Write code").click(timeout=T)
        card = pg.locator("#quick-pick article"); await expect(card.get_by_text("Good for:")).to_be_visible(); await expect(card.get_by_role("link", name=re.compile("^Open "))).to_have_attribute("href", re.compile("^https://")); ok("one tap gives one answer")

        await pg.goto(B + "/?tour=1"); d = pg.get_by_role("dialog")
        for i, t in enumerate(["Say the job", "In a hurry", "See what you could", "Stuck"]):
            await expect(d.get_by_role("heading", name=re.compile(t))).to_be_visible(timeout=T)
            await pg.keyboard.press("Tab"); assert await pg.evaluate("document.querySelector('[role=dialog]').contains(document.activeElement)"), "focus left the tour"
            if i < 3: await pg.keyboard.press("ArrowRight")
        await d.get_by_role("button", name="Start").click(); await expect(d).to_have_count(0); await expect(pg).to_have_url(B + "/"); ok("tour: four steps, by keyboard, focus stays inside")
        await pg.goto(B + "/?tour=1"); await expect(d).to_be_visible(timeout=T); await pg.keyboard.press("Escape"); await expect(d).to_have_count(0); ok("tour closes with Escape")

        await pg.goto(B + "/tools/chatgpt"); save = pg.get_by_role("button", name=re.compile("^Save")); await expect(save).to_be_enabled(timeout=T); await pg.wait_for_timeout(800); await save.click(); await expect(pg.get_by_text("Saved on this device")).to_be_visible()
        await pg.goto(B + "/saved"); await expect(pg.get_by_role("link", name=re.compile("ChatGPT"))).to_be_visible(timeout=T); await expect(pg.get_by_role("link", name="Keep it with a free account")).to_be_visible(); ok("saving works without an account")
        await pg.get_by_role("link", name="Keep it with a free account").click(); await expect(pg.get_by_role("heading", name="Join free")).to_be_visible(timeout=T); await expect(pg.get_by_text("will move to your account")).to_be_visible(); await expect(pg.get_by_role("button", name="Continue with Google")).to_be_visible(); await pg.screenshot(path=f"{SHOTS}/join.png"); ok("sign-up explains what is kept")

        await pg.goto(B + "/checkup"); box = pg.get_by_label("Add a tool"); await expect(box).to_be_enabled(timeout=T)
        await pg.get_by_label("Currency").select_option("INR")
        async def add(name, price):
            await box.fill(name); await box.press("Enter"); await pg.wait_for_timeout(120)
            await pg.locator("li", has=pg.get_by_role("link", name=name, exact=True)).get_by_label("You pay").fill(price)
        await add("ChatGPT", "1,999"); await add("Claude", "1999"); await expect(pg.get_by_text("Up to ₹23,988 a year")).to_be_visible(); ok("overlap found with typed prices")
        await add("Midjourney", "abc"); await expect(pg.get_by_text("₹47,976")).to_be_visible(); ok("nonsense price counts as zero")
        await add("Canva", "500"); await add("Cursor", "1700"); await expect(pg.get_by_text("the most on the free plan")).to_be_visible(); ok("free limit is explained, not hidden")
        await pg.reload(); await expect(pg.get_by_text("Up to ₹23,988 a year")).to_be_visible(timeout=T); ok("list survives a reload")
        await pg.get_by_role("button", name="Share my stack").click(); await expect(pg.get_by_role("status")).to_contain_text(re.compile("copied|Shared"), timeout=T)
        url = await pg.evaluate("navigator.clipboard.readText()"); assert "t=chatgpt,claude" in url and "1999" not in url, url; await pg.screenshot(path=f"{SHOTS}/checkup.png", full_page=True)
        await pg.goto(url); await expect(pg.get_by_role("heading", name="Someone's AI stack")).to_be_visible(timeout=T); og = await pg.locator('meta[property="og:image"]').get_attribute("content")
        r = await pg.request.get(B + "/api/og/stack?t=" + og.split("t=")[1]); assert r.status == 200 and r.headers["content-type"] == "image/png"; open(f"{SHOTS}/og.png", "wb").write(await r.body()); ok("shared link shows tools, never prices, with a picture")
        await pg.goto(B + "/my-stack?t=%3Cscript%3E,nope"); await expect(pg.get_by_text("This link has no tools in it")).to_be_visible(timeout=T); ok("broken share link is handled")

        H = {"Authorization": "Bearer local-studio", "Content-Type": "application/json"}
        stack = {"format": "launchlayer.stack", "version": 1, "currency": "INR", "items": [{"slug": "chatgpt", "price": 199900, "every": "month", "renews": "2027-01-31"}]}
        assert (await pg.request.post(B + "/api/ai-stack", headers=H, data=stack)).status == 402; ok("saving to the account needs Plus")
        await pg.goto(B + "/billing"); await pg.get_by_role("button", name="Get Plus").click(timeout=T); await pg.get_by_role("button", name="Pay", exact=True).click(timeout=T); await expect(pg.get_by_text("Paid.", exact=True)).to_be_visible(timeout=T); await pg.get_by_role("link", name="Return to Billing").click()
        await expect(pg.get_by_text("never charges you again")).to_be_visible(timeout=T); await expect(pg.get_by_text("₹299").first).to_be_visible(); ok("Plus bought once, with an end date")
        assert (await pg.request.post(B + "/api/ai-stack", headers=H, data=stack)).status == 200
        ics = await (await pg.request.get(B + "/api/ai-stack?as=ics", headers=H)).text(); assert "ChatGPT renews" in ics and "TRIGGER:-P3D" in ics
        assert "ChatGPT,1999.00,INR" in await (await pg.request.get(B + "/api/ai-stack?as=csv", headers=H)).text(); ok("renewal calendar and spreadsheet")
        assert (await pg.request.post(B + "/api/ai-stack", headers=H, data={**stack, "items": stack["items"] * 2})).status in (400, 422); ok("damaged stack refused")

        s = {"title": "How I plan my lessons", "role": "Teacher", "city": "Prayagraj", "task": "", "tools": ["chatgpt"], "steps": "I paste the chapter, ask for five questions, check each one by hand and print them for class.", "outcome": "Two evenings back every week", "hoursSaved": 4}
        assert (await pg.request.post(B + "/api/community", headers=H, data={"action": "stack", "stack": s})).status == 201
        assert (await pg.request.post(B + "/api/community", headers=H, data={"action": "stack", "stack": {**s, "steps": s["steps"] + " Call me on 9876543210"}})).status in (400, 422)
        await pg.goto(B + "/stacks"); await expect(pg.get_by_text("How I plan my lessons")).to_have_count(0)
        await pg.goto(B + "/ops?section=stacks"); await expect(pg.get_by_role("heading", name=re.compile("Community stacks"))).to_be_visible(timeout=T)
        pend = (await (await pg.request.get(B + "/api/community?what=pending", headers=H)).json())["stacks"]; assert len(pend) == 1
        assert (await pg.request.post(B + "/api/community", headers=H, data={"action": "review", "id": pend[0]["id"], "status": "approved"})).status == 200
        await pg.goto(B + "/stacks"); await expect(pg.get_by_text("How I plan my lessons")).to_be_visible(timeout=T); await pg.goto(B + "/tools/chatgpt"); await expect(pg.get_by_role("heading", name="How people use ChatGPT")).to_be_visible(timeout=T); ok("community stack: private until approved, then on the tool page")
        await pg.goto(B + "/community"); await expect(pg.get_by_role("heading", name="Circles: AI help, in person")).to_be_visible(timeout=T)
        assert (await pg.request.post(B + "/api/community", headers=H, data={"action": "outcome", "slug": "chatgpt", "answer": "yes"})).status == 200
        await pg.goto(B + "/tools/chatgpt"); await expect(pg.get_by_text("1 person has answered")).to_be_visible(timeout=T); ok("one answer is not shown as a percentage")
        for w in ["outcome&slug=../x", "helpful&id=", "nope"]: assert (await pg.request.get(B + "/api/community?what=" + w, headers=H)).status in (400, 422)
        for u in ["/api/community?what=circle", "/api/ai-stack"]: assert (await (await b.new_context()).request.get(B + u)).status == 401
        ok("bad and signed-out requests refused")

        async def mcp(name, args): return await (await pg.request.post(B + "/api/mcp", headers={"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}, data={"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": name, "arguments": args}})).json()
        r = (await mcp("check_ai_stack", {"tools": [{"slug": "chatgpt", "pricePerMonth": 20}, {"slug": "claude", "pricePerMonth": 20}, {"slug": "zzz", "pricePerMonth": 1}]}))["result"]["structuredContent"]; assert r["overlaps"][0]["couldSavePerYear"] == 240 and r["unknownSlugs"] == ["zzz"], r
        assert (await mcp("search_community_stacks", {"query": "teacher lessons"}))["result"]["structuredContent"]["total"] == 1; ok("assistants can check a stack and read community stacks")

        seen = []; pg.on("request", lambda r: seen.append(r.url) if ".mp4" in r.url else None)
        await pg.goto(B); film = pg.locator("section[aria-labelledby=film-heading]"); await film.scroll_into_view_if_needed(); await pg.wait_for_timeout(1200)
        assert await pg.locator("video").count() == 0 and not seen, seen; ok("film: no video loads before play")
        await film.get_by_role("link", name=re.compile("Play the film")).click(); v = film.locator("video"); await expect(v).to_be_visible()
        await pg.wait_for_function("(document.querySelector('video')?.currentTime ?? 0) > 1", timeout=T); assert await v.evaluate("v => v.textTracks.length === 1 && Math.round(v.duration) === 53 && v.videoWidth === 1920 && document.activeElement === v"); ok("film: plays with captions, focus on the player")
        await v.evaluate("v => { v.currentTime = 52.7 }"); await pg.wait_for_function("document.querySelector('video').ended", timeout=T); assert pg.url.rstrip("/") == B; await expect(film.get_by_role("button", name="Watch again")).to_be_visible(); ok("film: plays to the end, then offers the next step")
        await film.get_by_role("button", name="I need a tool").click(); assert await pg.locator("video").count() == 0; await expect(film.get_by_role("heading")).to_contain_text("40 tabs"); await film.get_by_role("button", name="I made something").click(); await film.get_by_role("link", name="List it free").first.click(); await pg.wait_for_url(re.compile("/submit")); ok("film: choose the other one, and go from the film to the form")
        # A maker who is not signed in fills the form first, joins last, and loses nothing.
        await pg.fill("#s-name", "Bill Reader"); await pg.fill("#s-url", "https://billreader.example.net"); await pg.fill("#s-tag", "Totals from a pile of paper bills"); await pg.fill("#s-desc", "Photograph paper bills and get a spreadsheet with totals, dates and shops. For small shops."); await pg.select_option("#s-cat", index=2)
        await pg.get_by_role("button", name="Join free and send").click(); await expect(pg.get_by_text("Choose at least one job it does.")).to_be_visible(); assert "/submit" in pg.url and "sign-in" not in pg.url
        chips = pg.locator("fieldset button"); [await chips.nth(i).click() for i in range(4)]; await expect(chips.nth(5)).to_be_disabled()
        await pg.get_by_role("button", name="Join free and send").click(); await pg.wait_for_url(re.compile("sign-in")); await expect(pg.get_by_text("What you typed is waiting for you")).to_be_visible()
        await pg.goto(B + "/submit"); await expect(pg.locator("#s-name")).to_have_value("Bill Reader"); await expect(pg.locator("fieldset button[aria-pressed=true]")).to_have_count(4); ok("maker: fill the form, join last, nothing typed is lost")
        nj = await b.new_context(java_script_enabled=False); q = await nj.new_page(); await q.goto(B); await q.get_by_role("link", name=re.compile("Play the film")).click(); await expect(q.locator("video[controls][preload=none]")).to_be_visible(); await expect(q.get_by_text("Nobody is searching for your name yet")).to_be_visible(); await nj.close(); ok("film: works without JavaScript on its own page")
        await pg.goto(B + "/lumi"); g = pg.locator("ul button[aria-pressed]"); await expect(g).to_have_count(20, timeout=T)
        for i in range(20): await g.nth(i).click()
        await pg.get_by_role("button", name="Sounds").first.click(); assert await pg.evaluate("localStorage.getItem('ll.sound.v1')") == "off"; ok("20 moods, and sounds switch off everywhere")

        await pg.goto(B + "/world"); await expect(pg.get_by_text("0 of 13 visited")).to_be_visible(timeout=60000)
        cv = pg.locator("canvas"); await cv.focus(); await pg.keyboard.down("KeyW")
        await expect(pg.locator("article").get_by_role("link", name=re.compile("See all"))).to_be_visible(timeout=90000); await pg.keyboard.up("KeyW"); await expect(pg.get_by_text("1 of 13 visited")).to_be_visible(); await pg.screenshot(path=f"{SHOTS}/world.png")
        await pg.get_by_role("button", name="Change my look").click(); await pg.get_by_role("button", name="party").click(); await pg.reload(); await expect(pg.get_by_text("1 of 13 visited")).to_be_visible(timeout=60000); assert '"hat":"party"' in await pg.evaluate("localStorage.getItem('ll.avatar.v1')"); ok("3D town: walk, visit, dress, and it is remembered")

        nb = await p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--disable-3d-apis"]); q = await nb.new_page(); await q.goto(B + "/world"); await expect(q.get_by_text("cannot show the 3D town")).to_be_visible(timeout=T); assert await q.locator("a[href='/categories/coding']").count() >= 1; await nb.close(); ok("no 3D support: the list still works")

        # Installed app: splash shows once, then leaves by itself.
        c2, a = await ctx(viewport={"width": 390, "height": 844}); await c2.add_init_script("window.Capacitor={isNativePlatform:()=>true}")
        await a.goto(B, wait_until="commit"); await expect(a.locator("#splash")).to_be_visible(timeout=T); await a.wait_for_timeout(700); await a.screenshot(path=f"{SHOTS}/splash.png"); await expect(a.locator("#splash")).to_be_hidden(timeout=6000)
        await a.goto(B + "/tools"); assert not await a.locator("#splash").is_visible(); await a.goto(B + "/billing"); await expect(a.get_by_text("cannot be bought in this app")).to_be_visible(timeout=T); ok("splash once per launch; no purchases inside the app")
        c3, w = await ctx(); await w.goto(B, wait_until="commit"); assert not await w.locator("#splash").is_visible(); ok("ordinary visitors never see the splash")

        # Small, large and unusual screens
        for vw, vh in [(320, 568), (360, 740), (430, 932), (844, 390), (820, 1180), (1920, 1080), (2560, 1200)]:
            cx, s2 = await ctx(viewport={"width": vw, "height": vh})
            for u in ["/", "/checkup", "/pricing", "/lumi", "/watch", "/watch/makers", "/submit", "/stacks", "/community", "/world", "/tools/chatgpt", "/sign-in", "/?tour=1"]:
                await s2.goto(B + u); await s2.wait_for_timeout(900)
                over = await s2.evaluate("document.documentElement.scrollWidth - innerWidth"); assert over <= 0, (vw, u, over)
                if u == "/?tour=1":
                    r = await s2.get_by_role("dialog").bounding_box(); assert r and r["y"] >= 0 and r["y"] + r["height"] <= vh + 1, (vw, vh, r)
                if vw in (320, 430): await s2.screenshot(path=f"{SHOTS}/s{vw}{re.sub(r'[^a-z]+', '-', u)}.png")
            await cx.close()
        ok("seven screen sizes, no sideways scrolling, tour always on screen")
        await b.close()
    print(f"{n} passed; page errors: {len(problems)}"); [print(x) for x in problems]
    raise SystemExit(1 if problems else 0)
asyncio.run(main())
