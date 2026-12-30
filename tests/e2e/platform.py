"""Browser test of the v0.15 journeys against `npm run dev` with LOCAL_STUDIO=1. No real money or data.
Run:  python3 tests/e2e/platform.py            (needs: pip install playwright, and Chrome)
"""
import asyncio, json, os, re
from datetime import datetime, timedelta, timezone
from playwright.async_api import async_playwright, expect

B = os.environ.get("BASE", "http://localhost:3000")
SHOTS = os.environ.get("SHOTS", "/tmp/shots")
os.makedirs(SHOTS, exist_ok=True)
problems, passed = [], []

def ok(name): passed.append(name); print("PASS", name, flush=True)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"))
        c = await b.new_context(viewport={"width": 1366, "height": 900})
        pg = await c.new_page()
        pg.on("pageerror", lambda e: problems.append(("pageerror", pg.url, str(e)[:300])))
        pg.on("console", lambda m: problems.append(("console", pg.url, m.text[:200] + " | " + " ".join(l.strip() for l in m.text.split("\n") if l.strip()[:1] in "+-")[-400:])) if m.type == "error" else None)
        async def dialog(d): await d.accept("Broken site, hidden for the test") if d.type == "prompt" else await d.accept()
        pg.on("dialog", lambda d: asyncio.ensure_future(dialog(d)))
        await c.add_init_script("localStorage.setItem('ll.consent.v1','denied')")
        T = 20000
        btn = lambda n, exact=True: pg.get_by_role("button", name=n, exact=exact)
        shot = lambda n: pg.screenshot(path=f"{SHOTS}/{n}.png", full_page=True)

        # First visit: from interests to a useful pick
        await pg.goto(B)
        await btn("Choose my interests").click(timeout=T); you = pg.locator("section[aria-labelledby=you]"); await you.get_by_role("button", name="Generate images").click(); await you.get_by_role("button", name="Write code").click()
        await btn("Show my picks").click()
        await expect(pg.get_by_role("heading", name="Picks for you today")).to_be_visible(timeout=T)
        await expect(pg.locator("section[aria-labelledby=you] li")).to_have_count(3, timeout=T)
        await pg.reload(); await expect(pg.locator("section[aria-labelledby=you] li")).to_have_count(3, timeout=T)
        await shot("home"); ok("interests give 3 picks and survive a reload")

        await pg.goto(B + "/pricing"); await expect(pg.get_by_text("₹499").first).to_be_visible(); await pg.get_by_label("I pay from another country").check(); await expect(pg.get_by_text("$9", exact=True)).to_be_visible(); await shot("pricing"); ok("pricing switches currency")

        # Subscribe, decline first, then pay
        async def subscribe(plan, step="Pay"):
            await pg.goto(B + "/billing"); row = pg.locator("li", has=pg.get_by_text(plan, exact=True)).first
            await row.get_by_role("button", name=re.compile("Subscribe|Switch|Choose|Pay")).click(timeout=T)
            await expect(pg.get_by_role("heading", name="Test payment")).to_be_visible(timeout=T)
            await btn(step).click(); await expect(pg.get_by_role("status").first).to_be_visible(timeout=T)
            await pg.get_by_role("link", name="Return to Billing").click()
        await subscribe("Maker Pro, monthly", "Decline the payment")
        await expect(pg.get_by_text("No payment has arrived")).to_be_visible(timeout=T); ok("declined payment gives no access")
        await subscribe("Maker Pro, monthly")
        await expect(pg.get_by_text("Payment confirmed")).to_be_visible(timeout=T); await expect(pg.get_by_text("Renews on")).to_be_visible(); await shot("billing"); ok("paid subscription becomes active")
        await btn("Receipt").first.click(); await expect(pg.get_by_role("heading", name="Payment receipt")).to_be_visible(); await shot("receipt"); await btn("Back").click(); ok("receipt opens")
        await subscribe("Maker Pro, yearly")
        await expect(pg.get_by_text("Changing to Maker Pro, yearly")).to_be_visible(timeout=T); ok("switch is booked for the next period, not charged twice")
        await btn("Cancel the change").click(); await expect(pg.get_by_text("The plan change is cancelled")).to_be_visible(timeout=T); await expect(pg.get_by_text("Ends on")).to_be_visible(); ok("cancelled plan keeps access to the paid date")

        # Maker: figures, placement request, approval, payment, label on the home page
        db = os.environ.get("LOCAL_DB", ".localdata/db.json")
        if os.path.exists(db):
            d = json.load(open(db)); uid = next(iter(d["billingOrders"].values()))["uid"]; at = datetime.now(timezone.utc)
            await pg.goto(B + "/maker"); await pg.get_by_label("Which product do you make?").fill("Gamma", timeout=T); await btn("Claim it").click(); await expect(pg.get_by_text("Not verified yet")).to_be_visible(timeout=T)
            d = json.load(open(db)); claim = next(x for x in d["listingClaims"].values() if x["slug"] == "gamma"); claim.update(status="verified", verifiedAt=at.isoformat())  # the site check itself is covered by unit tests
            for i in range(20):
                x = at - timedelta(days=i); m = f"gamma__{x:%Y-%m}"; d.setdefault("listingStats", {}).setdefault(m, {"id": m, "slug": "gamma", "month": f"{x:%Y-%m}", "days": {}})["days"][f"{x:%d}"] = {"v": 40 - i, "c": 9 - i // 3}
            json.dump(d, open(db, "w"))
            await pg.goto(B + "/maker"); await expect(pg.get_by_text("in the last 90 days")).to_be_visible(timeout=T); await expect(btn("Download as a spreadsheet")).to_be_visible(); ok("Maker Pro shows 90 days")
            await btn("Request a sponsored placement").click(); await pg.get_by_label("Your line, up to 90 characters").fill("Turn an outline into slides you can edit"); await btn("Send for review").click(); await expect(pg.get_by_text("Sent to an editor. If they")).to_be_visible(timeout=T); await shot("maker-insights")
            await pg.goto(B + "/ops?section=sponsors"); await btn("Approve").click(timeout=T); await expect(pg.get_by_text("The maker can pay now")).to_be_visible(timeout=T)
            await subscribe("Sponsored placement for Gamma"); await expect(pg.get_by_text("Payment confirmed")).to_be_visible(timeout=T)
            await pg.goto(B); s = pg.locator("section[aria-labelledby=sponsored]"); await expect(s.get_by_role("link", name="Gamma")).to_have_attribute("rel", "sponsored noopener", timeout=T); await shot("home-sponsored"); ok("paid placement appears, labelled")

        # Support
        await pg.goto(B + "/support?topic=payment"); await expect(pg.get_by_label("What is it about?")).to_have_value("payment", timeout=T)
        await pg.get_by_label("Subject").fill("Refund for a plan I bought by mistake"); await expect(pg.get_by_text("This may already be answered")).to_be_visible()
        await pg.get_by_label("Details").fill("I chose the wrong plan this morning. Please refund it."); await btn("Send").click(); await expect(pg.get_by_text("Our reply will appear")).to_be_visible(timeout=T); await shot("support"); ok("support request sent")
        await pg.goto(B + "/ops?section=support"); await pg.get_by_role("button", name=re.compile("Refund for a plan")).click(timeout=T); await pg.get_by_label("Reply", exact=True).fill("Thank you. Finance has your request and will decide today."); await btn("Reply and resolve").click(); await expect(pg.get_by_text("Sent and resolved.")).to_be_visible(timeout=T)
        await pg.goto(B + "/support"); await pg.get_by_role("button", name=re.compile("Refund for a plan")).click(timeout=T); await expect(pg.get_by_text("Finance has your request")).to_be_visible(); await btn("5 out of 5").click(); await expect(pg.get_by_text("You rated this 5")).to_be_visible(timeout=T); ok("staff reply reaches the person, who rates it")

        # Refunds
        await pg.goto(B + "/ops?section=money"); row = pg.locator("li", has=pg.get_by_text("LL-", exact=False)).filter(has_text="Maker Pro, monthly").first; await row.get_by_role("button", name="Refund").click(timeout=T); await pg.get_by_label("Amount").fill("100"); await pg.get_by_label("Reason", exact=True).fill("Bought by mistake"); await btn("Send refund").click(); await expect(pg.get_by_text("Refund sent.")).to_be_visible(timeout=T); await expect(pg.get_by_text("₹100 refunded").first).to_be_visible(); ok("partial refund")
        await row.get_by_role("button", name="Refund").click(); await expect(pg.get_by_label("Amount")).to_have_value("399.00"); await pg.get_by_label("Amount").fill("9999"); await expect(btn("Send refund")).to_be_disabled(); ok("cannot refund more than was paid")
        await btn("Check all with providers").click(); await expect(pg.get_by_text(re.compile(r"\d+ checked, 0 corrected, 0 failed"))).to_be_visible(timeout=T); await shot("ops-money"); ok("records match the provider")

        # Costs and overview
        await pg.goto(B + "/ops?section=costs"); await pg.get_by_label("Hosting").fill("150", timeout=T); await pg.get_by_label("Marketing").fill("50"); await pg.get_by_label("New paying customers").fill("1"); await btn("Save month").click(); await expect(pg.get_by_text("The overview now uses these")).to_be_visible(timeout=T)
        await pg.goto(B + "/ops"); await expect(pg.get_by_text("Contribution", exact=True)).to_be_visible(timeout=T); await shot("ops-overview"); ok("overview shows margin from entered costs")

        # Listings
        await pg.goto(B + "/ops?section=listings"); await btn("Add a listing").click(timeout=T)
        for l, v in {"Name": "Test Caption Maker", "Official site": "https://captions.example.net", "Maker": "Test Co", "One-line summary": "Adds captions to short videos", "Description": "Adds captions in several Indian languages to short videos, with a free plan for clips up to one minute."}.items(): await pg.get_by_label(l, exact=True).fill(v)
        await btn("Save and mark as checked today").click(); await expect(pg.get_by_text("Saved Test Caption Maker.")).to_be_visible(timeout=T)
        r = await pg.request.get(B + "/tools/test-caption-maker"); assert r.status == 200; ok("new listing is live")
        await pg.get_by_label("Find a listing").fill("caption maker"); await btn("Hide").click(); await expect(pg.get_by_text("is hidden.")).to_be_visible(timeout=T); await shot("ops-listings")
        r = await pg.request.get(B + "/tools/test-caption-maker"); assert r.status == 404, r.status; ok("hidden listing returns 404")

        # Links
        await pg.goto(B + "/leaving?u=" + "https%3A%2F%2Fpaypal.account-verify.com%2Flogin"); await expect(pg.get_by_role("heading", name=re.compile("Check this link|dangerous"))).to_be_visible(); await shot("leaving"); await btn("tell us the warning is wrong").click(); await expect(pg.get_by_text("A person will check it")).to_be_visible(timeout=T)
        await pg.goto(B + "/leaving?u=javascript:alert(1)"); await expect(pg.get_by_text("That link does not work")).to_be_visible(); assert await pg.locator('a[href^="javascript"]').count() == 0
        await pg.goto(B + "/ops?section=safety"); await btn("Mark as handled").click(timeout=T); await expect(pg.get_by_text("Closed.")).to_be_visible(timeout=T); ok("link warning, appeal and staff review")

        # Team, switches, developer
        await pg.goto(B + "/ops?section=team"); await pg.get_by_label("User ID").fill("user-abc-123", timeout=T); await pg.get_by_label("Name", exact=True).fill("Asha"); await pg.get_by_label("Role for the new person").select_option("finance"); await btn("Add to team").click(); await expect(pg.get_by_text("Added.")).to_be_visible(timeout=T); await shot("ops-team"); ok("team member added")
        await pg.goto(B + "/ops?section=developer"); await pg.get_by_role("switch", name=re.compile("payments")).click(timeout=T); await expect(pg.get_by_text("payments is off.")).to_be_visible(timeout=T)
        await pg.goto(B + "/billing"); await expect(pg.get_by_role("heading", name="Payments")).to_be_visible(timeout=T); assert await btn("Subscribe").count() == 0
        await pg.goto(B + "/ops?section=developer"); await pg.get_by_role("switch", name=re.compile("payments")).click(timeout=T); await expect(pg.get_by_text("payments is on.")).to_be_visible(timeout=T); await btn("Run checks").click(); await expect(pg.get_by_text("Private data stays private")).to_be_visible(timeout=T); await pg.wait_for_timeout(1500); await shot("ops-developer"); ok("switch stops new payments")
        await pg.goto(B + "/ops?section=log"); await expect(pg.get_by_text("flag changed").first).to_be_visible(timeout=T); ok("actions are in the activity log")
        await pg.goto(B + "/ops?section=people"); await expect(pg.get_by_label("Email, user ID or exact name")).to_be_visible(timeout=T)

        await pg.goto(B + "/help"); await pg.get_by_label("Search help").fill("upi money deducted"); await expect(pg.get_by_text("I paid, but my plan is not active")).to_be_visible(); await shot("help"); ok("help search")

        # Phones
        m = await b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True); await m.add_init_script("localStorage.setItem('ll.consent.v1','denied')"); mp = await m.new_page()
        for u in ["/", "/pricing", "/billing", "/support", "/help", "/ops", "/ops?section=money", "/ops?section=costs", "/ops?section=developer", "/leaving?u=https://bit.ly/x"]:
            await mp.goto(B + u); await mp.wait_for_timeout(1500)
            over = await mp.evaluate("document.documentElement.scrollWidth - innerWidth")
            assert over <= 0, (u, over)
            await mp.screenshot(path=f"{SHOTS}/m{re.sub(r'[^a-z]+', '-', u)}.png", full_page=True)
        ok("no sideways scrolling on a phone")
        for u in ["overview", "money", "team"]:
            assert (await (await b.new_context()).request.get(f"{B}/api/ops/{u}")).status == 401
        ok("operations data refused without sign-in")
        await b.close()
    # Expected: the screenshot tool hiding text cursors, the deliberate 401 probe, hidden-listing 404s, and Firebase when there is no internet.
    real = [x for x in problems if not re.search(r"404|401|ERR_TUNNEL|ERR_INTERNET|caret-color|Could not reach Cloud Firestore", x[2])]
    print(f"{len(passed)} passed; page errors: {len(real)}"); [print(x) for x in real]
    raise SystemExit(1 if real else 0)

asyncio.run(main())
