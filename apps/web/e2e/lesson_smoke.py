"""Smoke test for the Caching lesson against a running server.

Usage: python3 apps/web/e2e/lesson_smoke.py http://localhost:3123
Runs every check, prints ok or FAIL for each, and exits non-zero if any failed.
"""
import asyncio
import json
import re
import time
import sys
import urllib.request

from playwright.async_api import TimeoutError as PwTimeout, async_playwright, expect

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
STAGE_READY = ".stage-host[data-ready='true']"


async def lesson_flow(page):
    await page.goto(BASE + "/system-design/caching", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Survive the flash sale")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    # The diagram is a labelled figure (it holds controls, so it can't be an image).
    await expect(page.get_by_role("figure", name=re.compile("^Animated diagram:"))).to_have_count(1)
    assert await page.locator(".stage-host[role=img]").count() == 0
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Cache-aside, in slow motion")
    slider = page.locator("#ctl-hitRate")
    await expect(slider).to_be_enabled()
    await slider.focus()
    await page.keyboard.press("Home")
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowLeft")
    await expect(page.locator("[data-tile='load'] .tx-v")).to_have_text("92%", timeout=6000)
    await expect(page.locator(".narr h2")).to_have_text("Cache-aside, in slow motion")
    await page.reload(wait_until="load")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator(".narr h2")).to_have_text("Cache-aside, in slow motion")
    return "lesson loads; arrows step; slider at 0% shows 92% load without changing the step; reload resumes step 3"


async def chart_matches_model(page):
    await page.goto(BASE + "/system-design/caching", wait_until="load")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await page.evaluate("document.querySelector('.stage-host').scrollIntoView()")
    await page.wait_for_timeout(1500)
    seen = set()
    for _ in range(12):
        seen.add(await page.locator(".tx-chartv").inner_text())
        await page.wait_for_timeout(200)
    assert seen == {"92%"}, f"chart label read {sorted(seen)} while the step says 92%"
    return "chart label holds at the model's 92%"


async def unknown_lesson_404(page):
    res = await page.goto(BASE + "/system-design/nope", wait_until="load")
    assert res is not None and res.status == 404, f"expected 404, got {res.status if res else None}"
    return "unknown lesson is a 404"


async def cheatsheet_numbers(page):
    res = await page.goto(BASE + "/system-design/caching/cheatsheet", wait_until="load")
    assert res is not None and res.status == 200
    await expect(page.get_by_text("the database serves 1,080 a second and is 17% busy")).to_be_visible()
    return "cheatsheet quotes the model's numbers"


async def light_pages_skip_engine(page):
    # The stage engine, Zod, and lesson content (a step title from the first lesson).
    engine_markers = ["ALL KEYS EXPIRED", "$ZodType", "What the tail taught us"]
    for path in ["/", "/system-design", "/components"]:
        html = urllib.request.urlopen(BASE + path).read().decode()
        for src in set(re.findall(r'src="(/_next/static/[^"]+\.js)"', html)):
            body = urllib.request.urlopen(BASE + src).read().decode()
            hits = [m for m in engine_markers if m in body]
            assert not hits, f"{path} loads {src}, which contains {hits}"
    return "Home, subject and components pages load neither the stage engine, Zod nor lesson content"


async def cdn_flow(page):
    await page.goto(BASE + "/system-design/cdn", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Serve Mumbai from Mumbai")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='page'] .tx-v")).to_have_text("787 ms")
    ttl_panel = page.locator("section.try", has=page.locator("#ctl-ttlSec"))
    await expect(ttl_panel.locator(".try-readout")).to_have_text("Unlocks at step 5")
    await page.evaluate("document.querySelector('.stage-host').scrollIntoView()")
    await page.wait_for_timeout(1200)
    seen = set()
    for _ in range(8):
        seen.add(await page.locator(".tx-chartv").inner_text())
        await page.wait_for_timeout(200)
    assert seen == {"787 ms"}, f"chart label read {sorted(seen)} while step 1 says 787 ms"
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Hit or miss, in slow motion")
    await expect(page.locator("#ctl-originKm")).to_be_enabled()
    await page.locator("#ctl-originKm").focus()
    await page.keyboard.press("End")
    km_panel = page.locator("section.try", has=page.locator("#ctl-originKm"))
    await expect(km_panel.locator(".try-readout")).to_contain_text("250 ms")
    await expect(page.locator("[data-tile='rtt'] .tx-v")).to_have_text("250 ms", timeout=6000)
    await page.keyboard.press("Home")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Purge on change, keep pages short")
    await page.locator("#ctl-ttlSec").focus()
    await page.keyboard.press("Home")
    await expect(ttl_panel.locator(".try-readout")).to_contain_text("97%")
    await expect(page.locator("[data-tile='hits'] .tx-v")).to_have_text("97%", timeout=25000)
    return "CDN lesson: 787 ms with no edge, chart agrees, sliders unlock, a 10 s TTL keeps 97% at the edge"


async def cdn_resume_old_price(page):
    await page.goto(BASE + "/system-design/cdn", wait_until="load")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    for _ in range(3):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("The old price won't go away")
    await page.wait_for_timeout(600)  # the step is saved to IndexedDB asynchronously
    await page.reload(wait_until="load")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator(".narr h2")).to_have_text("The old price won't go away")
    await page.evaluate("document.querySelector('.stage-host').scrollIntoView()")
    await expect(page.locator("[data-price='origin']")).to_have_text("₹999", timeout=1500)
    await expect(page.locator("[data-price='origin']")).to_have_text("₹799", timeout=8000)
    return "resuming on the old-price step plays the price change instead of skipping it"


async def cdn_cheatsheet(page):
    res = await page.goto(BASE + "/system-design/cdn/cheatsheet", wait_until="load")
    assert res is not None and res.status == 200
    await expect(page.get_by_text("From Virginia a page takes 787 ms; from a Mumbai edge, 42 ms.")).to_be_visible()
    return "CDN cheatsheet quotes the model's numbers"


async def lesson_switch(page):
    await page.goto(BASE + "/system-design/caching", wait_until="load")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Cache-aside, in slow motion")
    await page.locator("aside.side a", has_text="Serve Mumbai from Mumbai").click()
    await page.wait_for_url("**/system-design/cdn")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator(".narr h2")).to_have_text("Mumbai waits on Virginia")
    await expect(page.locator("[data-tile='page']")).to_have_count(1)
    await expect(page.locator("[data-tile='load']")).to_have_count(0)
    return "switching lessons from Caching step 3 opens CDN fresh at step 1 with its own tiles"


async def set_range(page, selector, value):
    """Sets a range input the way a drag would, so React sees the change."""
    await page.evaluate(
        """([sel, v]) => {
            const el = document.querySelector(sel);
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, String(v));
            el.dispatchEvent(new Event("input", { bubbles: true }));
            el.dispatchEvent(new Event("change", { bubbles: true }));
        }""",
        [selector, value],
    )


async def latency_flow(page):
    await page.goto(BASE + "/system-design/latency-percentiles", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("The average is lying")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='avg'] .tx-v")).to_have_text("12 ms")
    await expect(page.locator("[data-tile='p99'] .tx-v")).to_have_text("—")
    await page.evaluate("document.querySelector('.stage-host').scrollIntoView()")
    await page.wait_for_timeout(1200)
    seen = set()
    for _ in range(8):
        seen.add(await page.locator(".tx-chartv").inner_text())
        await page.wait_for_timeout(200)
    assert seen == {"12 ms"}, f"chart label read {sorted(seen)} while step 1 says 12 ms"
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Watch p99, not the average")
    await expect(page.locator("#ctl-slowPct")).to_be_enabled()
    panel = page.locator("section.try", has=page.locator("#ctl-slowPct"))
    # A *Pct slider holds the percentage itself: 0.9 is 0.9%, and the label says so.
    await set_range(page, "#ctl-slowPct", 0.9)
    await expect(panel.locator(".try-val")).to_have_text("0.9%")
    await expect(panel.locator(".try-readout")).to_contain_text("the average is 4 ms and p99 is 2 ms")
    await set_range(page, "#ctl-slowPct", 1.1)
    await expect(panel.locator(".try-readout")).to_contain_text("the average is 4 ms and p99 is 200 ms")
    await expect(page.locator("[data-tile='p99'] .tx-v")).to_have_text("200 ms", timeout=6000)
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Ten calls, and one is slow")
    await page.locator("#ctl-calls").focus()
    await page.keyboard.press("End")
    calls_panel = page.locator("section.try", has=page.locator("#ctl-calls"))
    await expect(calls_panel.locator(".try-readout")).to_contain_text("63% of pages wait on a slow call")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Ask twice, keep the first answer")
    await expect(page.locator("[data-tile='p99'] .tx-v")).to_have_text("12 ms", timeout=10000)
    return "Latency lesson: 12 ms average, chart agrees, p99 jumps across 1% while the average stays 4 ms, 100 calls make 63% of pages slow, hedging brings page p99 to 12 ms"


async def latency_cheatsheet(page):
    res = await page.goto(BASE + "/system-design/latency-percentiles/cheatsheet", wait_until="load")
    assert res is not None and res.status == 200
    await expect(page.get_by_text("With 95% of requests at 2 ms and 5% at 200 ms, the average is 12 ms, p50 is 2 ms and p99 is 200 ms.")).to_be_visible()
    await expect(page.get_by_text("a page making 10 calls is slow 40% of the time")).to_be_visible()
    return "Latency cheatsheet quotes the model's numbers"


async def home_start_here(page):
    await page.goto(BASE + "/", wait_until="load")
    await expect(page.get_by_text("Start here · System Design · Lesson 1 of 59")).to_be_visible()
    await expect(page.get_by_text("The average is lying").first).to_be_visible()
    return "a new learner's Home card starts at Lesson 1 of 59, The average is lying"


async def vercel_scripts(page):
    await page.goto(BASE + "/", wait_until="load")
    await expect(page.locator("script[src$='/_vercel/insights/script.js']")).to_have_count(1)
    await expect(page.locator("script[src$='/_vercel/speed-insights/script.js']")).to_have_count(1)
    await page.goto(BASE + "/networks/dns", wait_until="load")
    await expect(page.locator("script[src$='/_vercel/insights/script.js']")).to_have_count(1)
    return "every page loads Vercel Analytics and Speed Insights once"


async def lesson_switch_latency(page):
    await page.goto(BASE + "/system-design/latency-percentiles", wait_until="load")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    for _ in range(3):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Ten calls, and one is slow")
    await page.locator("aside.side a", has_text="Survive the flash sale").click()
    await page.wait_for_url("**/system-design/caching")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator(".narr h2")).to_have_text("The database is drowning")
    await expect(page.locator("[data-tile='load']")).to_have_count(1)
    await expect(page.locator("[data-tile='slow']")).to_have_count(0)
    return "switching from Latency step 4 opens Caching fresh at step 1 with its own tiles"


async def queueing_flow(page):
    await page.goto(BASE + "/system-design/queueing", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Busy, then suddenly slow")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='response'] .tx-v")).to_have_text("20 ms")
    await expect(page.locator("[data-tile='busy'] .tx-v")).to_have_text("50%")
    await page.evaluate("document.querySelector('.stage-host').scrollIntoView()")
    await page.wait_for_timeout(1200)
    seen = set()
    for _ in range(8):
        seen.add(await page.locator(".tx-chartv").inner_text())
        await page.wait_for_timeout(200)
    assert seen == {"20 ms"}, f"chart label read {sorted(seen)} while step 1 says 20 ms"
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("The curve bends, then goes vertical")
    await expect(page.locator("#ctl-traffic")).to_be_enabled()
    panel = page.locator("section.try", has=page.locator("#ctl-traffic"))
    await set_range(page, "#ctl-traffic", 90)
    await expect(panel.locator(".try-readout")).to_contain_text("90% busy")
    await expect(panel.locator(".try-readout")).to_contain_text("takes 100 ms in all")
    await expect(page.locator("[data-tile='response'] .tx-v")).to_have_text("100 ms", timeout=8000)
    await expect(page.locator("[data-curve-label]")).to_have_text("90% busy → 100 ms", timeout=8000)
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Add a worker, buy headroom")
    await expect(page.locator("[data-tile='response'] .tx-v")).to_have_text("12.5 ms", timeout=8000)
    await page.locator("#ctl-workers").focus()
    await page.keyboard.press("End")
    workers_panel = page.locator("section.try", has=page.locator("#ctl-workers"))
    await expect(workers_panel.locator(".try-readout")).to_contain_text("With 4 workers")
    return "Queueing lesson: 20 ms at half busy, chart agrees, 90 a second reads 100 ms on the tile and the curve, a second worker brings it to 12.5 ms"


async def queueing_cheatsheet(page):
    res = await page.goto(BASE + "/system-design/queueing/cheatsheet", wait_until="load")
    assert res is not None and res.status == 200
    await expect(page.get_by_text("At 90 a second and 100 ms each, 9 requests are inside at once.")).to_be_visible()
    await expect(page.get_by_text("10× at 90%")).to_be_visible()
    return "Queueing cheatsheet quotes the model's numbers"


async def availability_flow(page):
    await page.goto(BASE + "/system-design/availability", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Nobody broke their promise")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='path'] .tx-v")).to_have_text("99.5%")
    await expect(page.locator("[data-tile='down'] .tx-v")).to_have_text("3 h 39 min")
    await expect(page.locator("[data-math-sum]")).to_have_text("99.9% × 5 services in a row = 99.5%")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Every hop costs you")
    await page.locator("#ctl-services").focus()
    await page.keyboard.press("End")
    panel = page.locator("section.try", has=page.locator("#ctl-services"))
    await expect(panel.locator(".try-readout")).to_contain_text("With 6 services in a row, checkout is up 99.4%")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Two copies of everything")
    await expect(page.locator("[data-tile='down'] .tx-v")).to_have_text("13 s", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Copies that fail together")
    await expect(page.locator("[data-tile='down'] .tx-v")).to_have_text("1 h 50 min", timeout=8000)
    return "Availability lesson: 99.5% and 3 h 39 min for five services, 6 services read 99.4%, two copies 13 s, shared failure 1 h 50 min"


async def estimation_flow(page):
    await page.goto(BASE + "/system-design/estimation", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("From users to servers")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-value='avg']")).to_have_text("926/s")
    await expect(page.locator("[data-tile='peak'] .tx-v")).to_have_text("—")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='peak'] .tx-v")).to_have_text("2,778/s", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Leave room for the queue")
    await expect(page.locator("[data-value='cores']")).to_have_text("24")
    await expect(page.locator(".tx-wlabel[data-wire='m3']")).to_have_text("÷ 120")
    await page.locator("#ctl-targetUtilPct").focus()
    await page.keyboard.press("End")
    panel = page.locator("section.try", has=page.locator("#ctl-targetUtilPct"))
    await expect(panel.locator(".try-readout")).to_contain_text("you need 16 cores")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("And next year?")
    await expect(page.locator("[data-tile='growth'] .tx-v")).to_have_text("42", timeout=8000)
    return "Estimation lesson: 926/s average, 2,778/s peak, 24 cores at 60% (16 at 90%), 42 cores next year"


async def scaling_flow(page):
    await page.goto(BASE + "/system-design/vertical-horizontal-scaling", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Bigger box or more boxes?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='capacity'] .tx-v")).to_have_text("3,200/s")
    await page.locator("#ctl-cores").focus()
    await page.keyboard.press("End")
    panel = page.locator("section.try", has=page.locator("#ctl-cores"))
    await expect(panel.locator(".try-readout")).to_contain_text("With 64 cores the server handles 12,800 a second")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='served'] .tx-v")).to_have_text("64%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Scale out: more boxes")
    await expect(page.locator("[data-tile='capacity'] .tx-v")).to_have_text("25,600/s", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='speedup'] .tx-v")).to_have_text("10×", timeout=8000)
    await expect(page.locator("[data-curve-label]")).to_have_text("16 servers → 16,306/s")
    return "Scaling lesson: 64 cores cap at 12,800/s (64% served), 16 servers 25,600/s, shared parts 10× and 16,306/s"


async def lb_flow(page):
    await page.goto(BASE + "/system-design/load-balancing", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Who gets the next request?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='served'] .tx-v")).to_have_text("48%")
    await expect(page.locator("[data-tile='lookups'] .tx-v")).to_have_text("overloaded")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='lookups'] .tx-v")).to_have_text("82 ms", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='lookups'] .tx-v")).to_have_text("27 ms", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Layer 4 or layer 7")
    await expect(page.locator("[data-tile='lookups'] .tx-v")).to_have_text("16 ms", timeout=8000)
    await expect(page.locator("[data-compare-row].on")).to_contain_text("Layer 7 by path")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("What a layer 4 or layer 7 balancer reads")
    await page.goto(BASE + "/networks", wait_until="load")
    await page.locator("main a[href='/system-design/load-balancing']").first.click()
    await expect(page).to_have_url(BASE + "/system-design/load-balancing")
    return "Load balancing lesson: one server 48% served, round robin 82 ms, least connections 27 ms, layer 7 by path 16 ms, then what each layer reads; Networks links in"


async def proxy_flow(page):
    await page.goto(BASE + "/system-design/proxies", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Who speaks for whom?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("100 GB")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("99.8%")
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Slow phones hold the workers")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("134", timeout=8000)
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("75%")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("21 ms", timeout=8000)
    await expect(page.locator("[data-buffering]")).to_have_text("buffering on")
    return "Proxy lesson: forward proxy saves 99.8% of 100 GB; slow phones need 134 workers (75% served); buffering holds a worker 21 ms"


async def health_flow(page):
    await page.goto(BASE + "/system-design/health-checks", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Is anyone still there?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("10%")
    await expect(page.locator("[data-tile='e'] .tx-v")).to_have_text("never")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Missed heartbeats give it away")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("9 of 10", timeout=16000)
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("0%")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Too eager to eject")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("0 of 10", timeout=28000)
    await expect(page.locator("[data-log]")).to_contain_text("no servers left")
    return "Health-check lesson: no checks fail 10%; checks eject the dead server (9 of 10, 0% failing); at the peak, ejection cascades to 0 of 10"


async def session_flow(page):
    await page.goto(BASE + "/system-design/stateless-services", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Where does my login live?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("67%")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("0%", timeout=6000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("A routine deploy logs users out")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("5,000")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Keep sessions in a shared store")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("0")
    await expect(page.locator("[data-tile='d'] .tx-v")).to_have_text("151 ms")
    panel = page.locator("section.try", has=page.locator("#ctl-baseMs"))
    await set_range(page, "#ctl-baseMs", 10)
    await expect(panel.locator(".try-val")).to_have_text("10 ms")
    await expect(panel.locator(".try-readout")).to_contain_text("makes it 10% slower")
    return "Stateless lesson: round robin loses 67% of logins; sticky 0%; a deploy logs out 5,000; a shared store logs out 0 for 1 ms (10% on a 10 ms request)"


async def data_flow(page):
    await page.goto(BASE + "/system-design/sql-vs-nosql", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Tables or documents?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("7 rows")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("1 read")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("A seller changes their name")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("20,000 writes")
    await expect(page.locator("[data-rewrite]")).to_have_text("all 20,000 rewritten", timeout=14000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("500 a day")
    return "SQL vs NoSQL lesson: 7 rows vs 1 read; a rename rewrites 20,000 listings in 10 s; 500 bad orders a day stored"


async def index_flow(page):
    await page.goto(BASE + "/system-design/indexing", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Stop reading every row")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("100,000")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("10 s")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("A B+ tree jumps straight there")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("0.5 ms")
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Every index taxes every write")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("4,000")
    panel = page.locator("section.try", has=page.locator("#ctl-secondary"))
    await set_range(page, "#ctl-secondary", 1)
    await expect(panel.locator(".try-readout")).to_contain_text("10,000 inserts a second")
    return "Indexing lesson: a scan reads 100,000 pages (10 s); the index reads 5 (0.5 ms); 4 extra indexes cut inserts to 4,000 a second"


async def repl_flow(page):
    await page.goto(BASE + "/system-design/replication", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Copies that fall behind")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("4,500")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("You save, then see the old value")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("45%")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("0%", timeout=6000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("The primary dies with writes in flight")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("90")
    await expect(page.locator("[data-role='r0']")).to_have_text("new primary: takes writes", timeout=16000)
    return "Replication lesson: 4,500 reads per replica; 45% of read-backs stale, 0% from the primary; a crash loses 90 writes, then Replica 1 is promoted"


async def shard_flow(page):
    await page.goto(BASE + "/system-design/sharding", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Too big for one database")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("400%")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Split by range: the newest shard burns")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("25%")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("80%", timeout=6000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("One hot key still burns one shard")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("176%", timeout=6000)
    panel = page.locator("section.try", has=page.locator("#ctl-split"))
    await set_range(page, "#ctl-split", 5)
    await expect(panel.locator(".try-readout")).to_contain_text("takes 4,000 writes a second")
    return "Sharding lesson: one primary 400% busy; range burns the last shard (25% stored); hash evens to 80%; a hot key 176% until split"


async def ring_flow(page):
    await page.goto(BASE + "/system-design/consistent-hashing", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Add a server, move few keys")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("80%")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("80%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Put keys and servers on a ring")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("19%", timeout=6000)
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Virtual nodes even it out")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("22%", timeout=6000)
    await expect(page.locator(".tx-ring circle.srv")).to_have_count(500)
    return "Consistent hashing lesson: mod N moves 80% of keys; a ring moves 19%; 100 virtual nodes bring the largest share to 22%"


async def bloom_flow(page):
    await page.goto(BASE + "/system-design/bloom-filters", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Definitely not here")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("10,000")
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Most misses never touch the disk")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("0.82%")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("2,066", timeout=6000)
    panel = page.locator("section.try", has=page.locator("#ctl-bitsPerKey"))
    await set_range(page, "#ctl-bitsPerKey", 20)
    await expect(panel.locator(".try-readout")).to_contain_text("false positives are 0.01%")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("14%")
    return "Bloom filter lesson: 10,000 disk reads become 2,066 at 0.82% false positives; 20 bits a key gives 0.01%; an outgrown filter climbs to 14%"


async def upload_flow(page):
    await page.goto(BASE + "/system-design/object-storage", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Let uploads skip your servers")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("16")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Hand out a signed URL")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("1", timeout=6000)
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Multipart: retry just one part")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("100 MB")
    panel = page.locator("section.try", has=page.locator("#ctl-partMb"))
    await set_range(page, "#ctl-partMb", 10)
    await expect(panel.locator(".try-val")).to_have_text("10 MB")
    await expect(panel.locator(".try-readout")).to_contain_text("a drop costs 10 MB: 16 s more")
    return "Object storage lesson: relaying uploads needs 16 servers; signed URLs need 1; multipart redoes one 100 MB part"


async def cap_flow(page):
    await page.goto(BASE + "/system-design/cap-theorem", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("When the network splits")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("2 ms")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("The link fails: refuse to stay correct")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("30%")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("30%", timeout=6000)
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("54,000")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("66 ms", timeout=6000)
    return "CAP lesson: CP refuses 30% during a split; AP answers all with 30% maybe stale and 54,000 writes to merge; cross-region writes take 66 ms"


async def timeline_flow(page):
    await page.goto(BASE + "/system-design/consistency-models", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("How current is this read?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("no")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("a reply to nothing")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("yes", timeout=6000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Causal: no reply before its post")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("neither yet", timeout=6000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("70 ms", timeout=6000)
    return "Consistency lesson: eventual shows a reply to nothing; read-your-writes fixes Asha; causal holds the reply; strong reads take 70 ms"


async def txn_flow(page):
    await page.goto(BASE + "/system-design/distributed-transactions", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("One order, three services")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("2")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Two-phase commit: all or nothing")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("40 ms")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("900", timeout=6000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("A saga undoes the steps already done")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("50", timeout=6000)
    return "Distributed transactions lesson: 2 broken orders a second; 2PC locks 40 ms; a dead coordinator blocks 900 orders; a saga compensates"


async def mq_flow(page):
    await page.goto(BASE + "/system-design/message-queues", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Absorb the spike")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("45,000")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("75%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Put a queue in between")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("0")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("90 s")
    panel = page.locator("section.try", has=page.locator("#ctl-workers"))
    await set_range(page, "#ctl-workers", 8)
    await expect(panel.locator(".try-readout")).to_contain_text("drains 38 s after the sale")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Dead-letter after a few tries")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("1.2%", timeout=6000)
    return "Message queue lesson: direct calls lose 45,000 jobs; a queue loses none (90 s longest wait); dead letters cap retry waste at 1.2%"


async def idem_flow(page):
    await page.goto(BASE + "/system-design/idempotency", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Charged twice?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("6")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Send an idempotency key")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("0", timeout=6000)
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Claim the key first")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("0", timeout=6000)
    return "Idempotency lesson: 6 double charges a second; a key stops retry doubles; an atomic claim stops the races"


async def limit_flow(page):
    await page.goto(BASE + "/system-design/rate-limiting", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("One client floods the API")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("40%")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("100%", timeout=6000)
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("10/s")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Short bursts are allowed")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("30 of 30")
    panel = page.locator("section.try", has=page.locator("#ctl-bucket"))
    await set_range(page, "#ctl-bucket", 20)
    await expect(panel.locator(".try-readout")).to_contain_text("lets 20 of a 30-request burst through")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("40/s", timeout=6000)
    return "Rate limiting lesson: a flood leaves 40% served; a token bucket restores 100% and holds the flooder to 10/s; bursts of 30 pass; per-server buckets give 40/s"


async def fanout_flow(page):
    await page.goto(BASE + "/system-design/fan-out", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("A celebrity posts")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("1,500,000/s")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("20 s", timeout=6000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("4,000,000/s", timeout=6000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Push most posts, pull celebrities")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("120,000/s", timeout=6000)
    return "Fan-out lesson: push writes 1,500,000 a second; a celebrity post takes 20 s; pull costs 4,000,000 lookups a second; hybrid 120,000"


async def gateway_flow(page):
    await page.goto(BASE + "/system-design/api-gateway", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("One front door")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("6")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("1", timeout=6000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("One call for the whole screen")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("144 ms")
    panel = page.locator("section.try", has=page.locator("#ctl-rttMs"))
    await set_range(page, "#ctl-rttMs", 300)
    await expect(panel.locator(".try-val")).to_have_text("300 ms")
    await expect(panel.locator(".try-readout")).to_contain_text("takes 344 ms")
    return "API gateway lesson: 6 sign-in checks become 1; aggregation brings the home screen to 144 ms (344 ms on a 300 ms link)"


async def micro_flow(page):
    await page.goto(BASE + "/system-design/monolith-vs-microservices", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Split it, or keep it whole?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("12 h")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Split it along team lines")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("15 min", timeout=6000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("99.5%", timeout=6000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("10 GB", timeout=6000)
    return "Monolith vs microservices lesson: a 12-hour shared deploy line; 15-minute team deploys; checkout at 99.5% over network calls; scaling search takes 10 GB instead of 40"


async def retry_flow(page):
    await page.goto(BASE + "/system-design/retries-and-circuit-breakers", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Don't kick a slow service")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("100 ms")
    panel = page.locator("section.try", has=page.locator("#ctl-pricingTimeoutMs"))
    await set_range(page, "#ctl-pricingTimeoutMs", 800)
    await expect(panel.locator(".try-readout")).to_contain_text("-300 ms spare")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("A slow service, then a retry storm")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("1,500/s")
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("A circuit breaker gives it room")
    await expect(page.locator("[data-brk]")).to_contain_text("OPEN", timeout=6000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("100%", timeout=16000)
    return "Retries lesson: a 100 ms timeout margin (-300 ms if pricing gets 800 ms); a storm offers 1,500 calls a second; the breaker opens, then recovers to 100%"


async def leader_flow(page):
    await page.goto(BASE + "/system-design/leader-election", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Who's in charge now?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("3 of 5")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("The leader dies: an election")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("n2", timeout=8000)
    panel = page.locator("section.try", has=page.locator("#ctl-electionTimeoutMs"))
    await set_range(page, "#ctl-electionTimeoutMs", 300)
    await expect(panel.locator(".try-readout")).to_contain_text("310 ms")
    await expect(panel.locator(".try-readout")).to_contain_text("60 needless elections")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Split in two, only the majority leads")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("2 of 5")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("A fencing token stops a stale write")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("rejected", timeout=12000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("34")
    return "Leader election lesson: a majority of 3 of 5; n2 takes over (310 ms with a 300 ms timeout, 60 needless elections a day); a 2-server side can't lead; token 33 is rejected after 34"


async def region_flow(page):
    await page.goto(BASE + "/system-design/multi-region", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("A whole region goes dark")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("172 ms")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Mumbai goes dark")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("90 s")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("2.5 min")
    await expect(page.locator("[data-fotext]")).to_contain_text("everyone on Virginia", timeout=20000)
    panel = page.locator("section.try", has=page.locator("#ctl-dnsTtlSec"))
    await set_range(page, "#ctl-dnsTtlSec", 300)
    await expect(panel.locator(".try-readout")).to_contain_text("6.5 min")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Both regions serve")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("10 ms")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("0 s")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Replication lag crosses the ocean")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("new address", timeout=8000)
    return "Multi-region lesson: the standby trails by 172 ms; active-passive stops writes for 90 s and moves everyone in 2.5 min (6.5 min with a 300 s TTL); active-active keeps US users up; a read in Virginia catches up"


async def method_flow(page):
    await page.goto(BASE + "/system-design/design-method", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Forty-five minutes, one whiteboard")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("66,667/s")
    await expect(page.locator("[data-node='clock'] .tx-calc-s")).to_have_text("Minutes 0–5: requirements")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(3):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Draw the simple design first")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("1,333%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Deep dive: absorb the burst")
    batch = page.locator("section.try", has=page.locator("#ctl-batchSize"))
    await set_range(page, "#ctl-batchSize", 10)
    await expect(batch.locator(".try-readout")).to_contain_text("133%")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Find what can still break")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("0%", timeout=8000)
    await expect(page.locator("[data-node='clock'] .tx-calc-s")).to_have_text("Minutes 40–45: bottlenecks")
    return "Design-method lesson: 66,667 votes a second at peak; writing each straight to the database makes it 1,333% busy; batches of 10 still overload it (133%); with the database down the queue loses 0%"


async def url_flow(page):
    await page.goto(BASE + "/system-design/url-shortener", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Turn a long link into seven characters")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("13,889/s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(3):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Full traffic swamps the database")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("278%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Put a cache in front")
    cache = page.locator("section.try", has=page.locator("#ctl-cacheHitPct"))
    await set_range(page, "#ctl-cacheHitPct", 50)
    await expect(cache.locator(".try-readout")).to_contain_text("139%")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Codes that never clash")
    await expect(page.locator("[data-node='ids'] .tx-b62-id")).to_contain_text("→")
    codes = page.locator("section.try", has=page.locator("#ctl-codeLength"))
    await set_range(page, "#ctl-codeLength", 6)
    await expect(codes.locator(".try-readout")).to_contain_text("96%")
    return "URL shortener lesson: 13,889 clicks a second swamp one database (278% busy); a 50% cache still leaves it at 139%; the counter mints base-62 codes, and six characters use 96% of them"


async def ids_flow(page):
    await page.goto(BASE + "/system-design/unique-ids", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Never hand out the same ID twice")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("100,000/s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Fifty servers swamp the counter")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("2,000%", timeout=8000)
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Time, machine and sequence in 64 bits")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("4,096,000/s", timeout=8000)
    bits = page.locator("section.try", has=page.locator("#ctl-machineBits"))
    await set_range(page, "#ctl-machineBits", 5)
    await expect(bits.locator(".try-readout")).to_contain_text("32 machine numbers")
    await expect(page.locator("[data-node='layout'] [data-bits-vals]")).to_have_text("machine 37 doesn't fit in 5 bits")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Clocks go back; numbers must not repeat")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("none")
    return "Unique IDs lesson: 100,000 IDs a second make one counter 2,000% busy; 41+10+12 bits give 4,096,000 a second per machine; 5 machine bits leave only 32 numbers; a clock step back repeats none"


async def kv_flow(page):
    await page.goto(BASE + "/system-design/key-value-store", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("A store that always takes the write")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("120,000/s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("One node dies, its keys go with it")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("20%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Keep three copies; agree by quorum")
    write = page.locator("section.try", has=page.locator("#ctl-writeQuorum"))
    read = page.locator("section.try", has=page.locator("#ctl-readQuorum"))
    await set_range(page, "#ctl-writeQuorum", 1)
    await expect(write.locator(".try-readout")).to_contain_text("4 ms")
    await set_range(page, "#ctl-readQuorum", 1)
    await expect(read.locator(".try-readout")).to_contain_text("67%")
    await expect(page.locator("[data-node='quorum'] .tx-calc-s")).to_have_text("W 1 + R 1 ≤ N 3: a read can miss the latest write")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("A replica is down: write next door")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("100%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Two writes at once: keep both")
    await expect(page.locator("[data-node='vc'] li", has_text="2 siblings")).to_be_visible(timeout=12000)
    return "Key-value lesson: a dead node with one copy loses 20% of keys; W 1 + R 1 writes in 4 ms but 67% of reads miss a fresh write; with B down, W 2 still accepts 100%; concurrent cart writes become 2 siblings"


async def limiter_flow(page):
    await page.goto(BASE + "/system-design/distributed-rate-limiter", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("One limit across a thousand servers")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("600/min")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Twenty gateways, twenty limits")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("150/s", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("One counter every gateway shares")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("160%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Split the counters across shards")
    shards = page.locator("section.try", has=page.locator("#ctl-redisShards"))
    await set_range(page, "#ctl-redisShards", 2)
    await expect(shards.locator(".try-readout")).to_contain_text("80%")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("A counter shard dies")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("25%", timeout=8000)
    return "Rate-limiter lesson: 20 gateways counting alone allow 150/s for a 10/s key; one shared counter store is 160% busy; 2 shards bring it to 80%; a dead shard of 4 leaves 25% of keys unchecked"


async def crawl_flow(page):
    await page.goto(BASE + "/system-design/web-crawler", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Read the whole web, politely")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("772/s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("The queue hammers one site")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("98%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Give every site its own queue")
    await expect(page.locator("[data-node='frontier'] .tx-hq-row")).to_have_count(4)
    delay = page.locator("section.try", has=page.locator("#ctl-politeDelay"))
    await set_range(page, "#ctl-politeDelay", 2)
    await expect(delay.locator(".try-readout")).to_contain_text("1,543")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Don't fetch a URL twice")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("6 GB", timeout=8000)
    return "Crawler lesson: 772 pages a second; a plain queue sends 463/s to one site, 98% refused; per-site queues at a 2 s delay need 1,543 sites at once; a 6 GB Bloom filter drops seen links"


async def search_flow(page):
    await page.goto(BASE + "/system-design/search-engine", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Find it among a billion pages")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("2,315/s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Two billion rows, one at a time")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("7 min", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Turn it around: words to documents")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("30 ms", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Indexing takes time; say how long")
    refresh = page.locator("section.try", has=page.locator("#ctl-refreshSec"))
    await set_range(page, "#ctl-refreshSec", 10)
    await expect(refresh.locator(".try-readout")).to_contain_text("11 s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Everyone searches the same thing")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("80%", timeout=8000)
    return "Search lesson: 2,315 searches a second; a LIKE scan of 2 billion rows takes 7 min; an inverted index answers in 30 ms; a 10 s refresh means 11 s to searchable; 80% of a trending term comes from cache"


async def suggest_flow(page):
    await page.goto(BASE + "/system-design/search-autocomplete", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Guess the query after two letters")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("55,556/s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Every keystroke is a sort")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("2,568%", timeout=8000)
    letters = page.locator("section.try", has=page.locator("#ctl-prefixLen"))
    await set_range(page, "#ctl-prefixLen", 1)
    await expect(letters.locator(".try-readout")).to_contain_text("769 ms")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("A trie with the answers already in it")
    await expect(page.locator("[data-node='trie'] .tx-trie li").first).not_to_be_empty()
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("19 GB", timeout=8000)
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Answer before it leaves the browser")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("38,889/s", timeout=8000)
    return "Autocomplete lesson: 55,556 requests a second at peak; sorting per keystroke makes the database 2,568% busy (769 ms for one letter); a 19 GB trie answers instead; the browser cache leaves 38,889/s for the servers"


async def notify_flow(page):
    await page.goto(BASE + "/system-design/notification-service", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("A million alerts, none sent twice")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("4,051/s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("One slow channel holds up the rest")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("42 min", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("A queue per channel")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("5 min", timeout=8000)
    sms = page.locator("section.try", has=page.locator("#ctl-smsRate"))
    await set_range(page, "#ctl-smsRate", 2500)
    await expect(sms.locator(".try-readout")).to_contain_text("100%")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Finding the audience takes time too")
    parts = page.locator("section.try", has=page.locator("#ctl-partitions"))
    await set_range(page, "#ctl-partitions", 16)
    await expect(parts.locator(".try-readout")).to_contain_text("8 min")
    return "Notification lesson: one shared queue holds push behind a 300/s SMS gateway for 42 min; a queue per channel finishes push in 5 min; 2,500 SMS/s meets the deadline; 16 partitions take 8 min to resolve the audience"


async def feed_flow(page):
    await page.goto(BASE + "/system-design/photo-feed", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Fill the home feed in a blink")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("28,935/s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Two hundred lookups per load")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("1,157%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Push each post into followers' feeds")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("1", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("One post, eighty million writes")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("7 min", timeout=8000)
    celeb = page.locator("section.try", has=page.locator("#ctl-celebFollowers"))
    await set_range(page, "#ctl-celebFollowers", 1000000)
    await expect(celeb.locator(".try-readout")).to_contain_text("5 s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Push for most, pull for the few")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("17%", timeout=8000)
    return "Feed lesson: 28,935 loads a second; pulling 200 accounts per load makes the posts store 1,157% busy; pushing makes a load 1 lookup; an 80M-follower post takes 7 min to push (1M: 5 s); the hybrid keeps the store at 17%"


async def chat_flow(page):
    await page.goto(BASE + "/system-design/chat-app", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Delivered, read, and in order")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("2.5 million/s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Ask the server for news")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("98%", timeout=8000)
    poll = page.locator("section.try", has=page.locator("#ctl-pollInterval"))
    await set_range(page, "#ctl-pollInterval", 1)
    await expect(poll.locator(".try-readout")).to_contain_text("500 million")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Keep a connection open")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("1,000", timeout=8000)
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Groups: one send, many deliveries")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("61%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-node='presence'] .tx-pres-row.on")).to_have_count(2)
    return "Chat lesson: 2.5 million deliveries a second; polling is 98% empty (1 s polls: 500 million a second); 1,000 chat servers hold the sockets; groups make 61% of deliveries; presence shows who is online"


async def nearby_flow(page):
    await page.goto(BASE + "/system-design/proximity-service", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Places within two kilometres")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("17,361/s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Two bands around the world")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("868%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Cut the map into cells")
    await expect(page.locator("[data-node='geo'] .tx-calc-s")).to_have_text("length 6: 5 × 8 = 40 cells read")
    length = page.locator("section.try", has=page.locator("#ctl-geoLen"))
    await set_range(page, "#ctl-geoLen", 5)
    await expect(length.locator(".try-readout")).to_contain_text("65 ms")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Keep the index in memory, many times")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("12", timeout=8000)
    return "Proximity lesson: 17,361 searches a second; lat/lon indexes make the database 868% busy; geohash length 6 reads 40 cells (length 5: 65 ms a search); a 3.2 GB index in memory on 12 servers"


async def friends_flow(page):
    await page.goto(BASE + "/system-design/nearby-friends", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Which friends are close right now?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("2 million/s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Everyone asking about everyone")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("30,000%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Publish to a channel, friends subscribe")
    await expect(page.locator("[data-node='pubsub'] .tx-ps-row.near")).to_have_count(2)
    every = page.locator("section.try", has=page.locator("#ctl-updateEvery"))
    await set_range(page, "#ctl-updateEvery", 10)
    await expect(every.locator(".try-readout")).to_contain_text("120 million")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Spread the channels across nodes")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("60", timeout=8000)
    return "Nearby-friends lesson: 2 million updates a second; polling makes the database 30,000% busy; pub/sub reaches 2 near friends per update (10 s updates: 120 million messages a second); 60 pub/sub nodes"


async def ride_flow(page):
    await page.goto(BASE + "/system-design/ride-hailing", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("A car for every rider in seconds")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("900")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Pings drown the trips")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("2,503%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Keep only where drivers are now")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("42", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Claim the driver before offering")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("2,000", timeout=8000)
    await expect(page.locator("[data-node='dispatch'] .tx-disp-row")).to_have_count(3)
    match = page.locator("section.try", has=page.locator("#ctl-matchTime"))
    await set_range(page, "#ctl-matchTime", 4)
    await expect(match.locator(".try-readout")).to_contain_text("4,000")
    return "Ride-hailing lesson: pings outnumber trip writes 900 to 1; one database is 2,503% busy; the in-memory index gives 42 candidates; 2,000 matches in flight (4 s matching: 4,000)"


async def maps_flow(page):
    await page.goto(BASE + "/system-design/maps-navigation", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("The fastest way home")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("12,000,000/s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Drawing the same tile again and again")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("24,000%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Draw once, serve from the edge")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("240,000/s", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Searching every road")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("1,257%", timeout=8000)
    trip = page.locator("section.try", has=page.locator("#ctl-tripKm"))
    await set_range(page, "#ctl-tripKm", 80)
    await expect(trip.locator(".try-readout")).to_contain_text("2,513,274")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Shortcuts and today's speeds")
    await expect(page.locator("[data-node='graph'] .tx-rg.fast")).to_have_count(1)
    return "Maps lesson: 12 million tile requests a second; drawing on request is 24,000% busy; the CDN leaves 240,000 a second for the store; a plain search is 1,257% busy (80 km trip: 2,513,274 intersections); shortcuts"


async def video_flow(page):
    await page.goto(BASE + "/system-design/video-streaming", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Upload once, play anywhere")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("25 Tbps")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("One place, one quality")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("1,250%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Encode once into a ladder")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("38 s", timeout=8000)
    await expect(page.locator("[data-node='workers'] .tx-tc-row")).to_have_count(4)
    enc = page.locator("section.try", has=page.locator("#ctl-workers"))
    await set_range(page, "#ctl-workers", 900)
    await expect(enc.locator(".try-readout")).to_contain_text("26 s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Copies inside viewers' providers")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("0.5 Tbps", timeout=8000)
    edge = page.locator("section.try", has=page.locator("#ctl-edgeHitPct"))
    await set_range(page, "#ctl-edgeHitPct", 70)
    await expect(edge.locator(".try-readout")).to_contain_text("7.5 Tbps")
    return "Video lesson: 25 Tbps at peak; the store alone is 1,250% busy; parallel encoding plays in 38 s (900 encoders: 26 s); the edge leaves 0.5 Tbps for the origin (70% hit: 7.5)"


async def sync_flow(page):
    await page.goto(BASE + "/system-design/file-sync", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Edit on a laptop, see it on a phone")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("41,667/s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Moving whole files for small edits")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("278%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Cut files into chunks")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("139%", timeout=8000)
    await expect(page.locator("[data-node='chunks'] .tx-bs-row")).to_have_count(2)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Cut where the content says")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("78%", timeout=8000)
    size = page.locator("section.try", has=page.locator("#ctl-fileMb"))
    await set_range(page, "#ctl-fileMb", 2048)
    await expect(size.locator(".try-readout")).to_contain_text("0.39%")
    return "File sync lesson: 41,667 changes a second at peak; whole files make the upload tier 278% busy; fixed chunks 139%; content-defined chunks 78% (a 2 GB file sends 0.39%)"


async def objects_flow(page):
    await page.goto(BASE + "/system-design/object-store-internals", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Store a trillion files, lose none")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("250 PB")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("A disk a day, gone for good")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("2%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Three copies, three racks")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("750 PB", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Pieces and parity")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("350 PB", timeout=8000)
    await expect(page.locator("[data-node='store'] .tx-ec-disks i.par")).to_have_count(4)
    parity = page.locator("section.try", has=page.locator("#ctl-parity"))
    await set_range(page, "#ctl-parity", 2)
    await expect(parity.locator(".try-readout")).to_contain_text("300 PB")
    return "Object store lesson: 250 PB of data; one copy loses 2% a year; three copies take 750 PB; 10 + 4 erasure coding takes 350 PB (2 parity: 300 PB)"


async def email_flow(page):
    await page.goto(BASE + "/system-design/email-service", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("An inbox for a billion people")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("1,388,889/s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Too much mail for one machine")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("2,778%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Shard by user, attachments aside")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("65,700", timeout=8000)
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Sending without landing in spam")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("30,000", timeout=8000)
    dead = page.locator("section.try", has=page.locator("#ctl-deadPct"))
    await set_range(page, "#ctl-deadPct", 2)
    await expect(dead.locator(".try-readout")).to_contain_text("10,000")
    return "Email lesson: 1,388,889 messages a second at peak; one database is 2,778% busy; 65,700 mailbox shards for a year; 30,000 hard bounces from one campaign (2% dead: 10,000)"


async def mqd_flow(page):
    await page.goto(BASE + "/system-design/message-queue-design", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("A queue that keeps every message")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("2 GB/s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("One disk, one reader")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("400%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("An append-only log in partitions")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("17%", timeout=8000)
    await expect(page.locator("[data-node='parts'] .tx-pt-row")).to_have_count(4)
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Groups and offsets")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("400", timeout=8000)
    group = page.locator("section.try", has=page.locator("#ctl-consumers"))
    await set_range(page, "#ctl-consumers", 600)
    await expect(group.locator(".try-readout")).to_contain_text("200")
    return "Message queue lesson: 2 GB/s in; one broker is 400% busy; a partitioned log over 24 brokers is 17% busy; 400 consumers busy (600 in the group: 200 idle)"


async def metrics_flow(page):
    await page.goto(BASE + "/system-design/metrics-alerting", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Spot the outage before users do")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("800,000/s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Too many tiny writes, too many points")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("400%", timeout=8000)
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Roll up the old data")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("12 TB", timeout=8000)
    await expect(page.locator("[data-node='history'] .tx-rup-bars i.hr")).to_have_count(12)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Labels and alerts")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("25,000,000", timeout=8000)
    ids = page.locator("section.try", has=page.locator("#ctl-userIds"))
    await set_range(page, "#ctl-userIds", 0)
    await expect(ids.locator(".try-readout")).to_contain_text("2,500")
    return "Metrics lesson: 800,000 samples a second; rows in one database are 400% busy; rollups keep two years in 12 TB; a user-ID label makes 25,000,000 series (no IDs: 2,500)"


async def clicks_flow(page):
    await page.goto(BASE + "/system-design/click-aggregation", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Count every click exactly once")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("277,778/s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Too many writes, and some counted twice")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("556%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Log first, count in memory")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("10,000/s", timeout=8000)
    await expect(page.locator("[data-node='agg'] .tx-wm-win")).to_have_count(3)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("When is a minute finished?")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("1.6%", timeout=8000)
    slack = page.locator("section.try", has=page.locator("#ctl-slackSec"))
    await set_range(page, "#ctl-slackSec", 120)
    await expect(slack.locator(".try-readout")).to_contain_text("0.74%")
    return "Click aggregation lesson: 277,778 clicks a second at peak; a counter per click is 556% busy; per-minute rows are 10,000 a second; 1.6% of clicks miss a 30 s watermark (120 s: 0.74%)"


async def board_flow(page):
    await page.goto(BASE + "/system-design/leaderboard", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Rank ten million players live")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("17,361/s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Counting millions for every look")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("27,127%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("A sorted set in memory")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("29%", timeout=8000)
    await expect(page.locator("[data-node='board'] .tx-zs-row.me")).to_have_count(1)
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("More boards, bigger boards")
    size = page.locator("section.try", has=page.locator("#ctl-players"))
    await set_range(page, "#ctl-players", 100000000)
    await expect(size.locator(".try-readout")).to_contain_text("58%")
    return "Leaderboard lesson: 17,361 rank checks a second; counting in SQL is 27,127% busy; a sorted set is 29% busy; a 100-million board needs 5 shards at 58%"


async def rag_flow(page):
    await page.goto(BASE + "/system-design/rag-serving", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Answer from your own documents")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("37 GB")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Answers take seconds, and they pile up")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("4,167%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Batch the GPU's work")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("3", timeout=8000)
    await expect(page.locator("[data-node='index'] .tx-fun-row")).to_have_count(4)
    batch = page.locator("section.try", has=page.locator("#ctl-perGpu"))
    await set_range(page, "#ctl-perGpu", 5)
    await expect(batch.locator(".try-readout")).to_contain_text("9")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Keep the index honest")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("42 min stale", timeout=8000)
    return "RAG lesson: 37 GB of vectors; one GPU at a time is 4,167% busy; batching needs 3 GPUs (5 per GPU: 9); a 500,000-document edit is 42 min stale"


async def hotel_flow(page):
    await page.goto(BASE + "/system-design/hotel-booking", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Never sell the same room twice")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("926/s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Two guests, one room")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("800/day", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Let the database refuse")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("0", timeout=8000)
    await expect(page.locator("[data-node='race'] .tx-lk-row")).to_have_count(2)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Holds and retries")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("22,222", timeout=8000)
    hold = page.locator("section.try", has=page.locator("#ctl-holdMin"))
    await set_range(page, "#ctl-holdMin", 30)
    await expect(hold.locator(".try-readout")).to_contain_text("66,667")
    return "Hotel lesson: 926 searches a second at peak; check-then-insert sells 800 rooms a day twice; the database refuses overlaps; 22,222 rooms held at once (30-minute holds: 66,667)"


async def orders_flow(page):
    await page.goto(BASE + "/system-design/orders-inventory", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Sell only what's on the shelf")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("833/s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("The flash sale oversells")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("1,667 units", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Check and subtract in one statement")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("167%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Split the hot row")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("17%", timeout=8000)
    split = page.locator("section.try", has=page.locator("#ctl-subCounters"))
    await set_range(page, "#ctl-subCounters", 2)
    await expect(split.locator(".try-readout")).to_contain_text("83%")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("The order saga")
    await expect(page.locator("[data-node='saga'] .tx-log li")).to_have_count(5)
    return "Orders lesson: 833 checkouts a second in a flash sale; check-pay-subtract oversells 1,667 units; the guarded update's row is 167% busy; 10 sub-counters bring it to 17% (2: 83%); the saga"


async def payment_flow(page):
    await page.goto(BASE + "/system-design/payment-system", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Take the money exactly once")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("694/s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("The crash between charge and record")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("2,000/day", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Write the intent first")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("0", timeout=8000)
    timeouts = page.locator("section.try", has=page.locator("#ctl-timeoutsPer10k"))
    await set_range(page, "#ctl-timeoutsPer10k", 5)
    await expect(timeouts.locator(".try-readout")).to_contain_text("10,000")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Authorize, capture, and a ledger that balances")
    await expect(page.locator("[data-node='ledger'] .tx-dbl-cap")).to_contain_text("debits")
    return "Payment lesson: 694 payments a second at peak; charge-then-record makes 2,000 double charges a day (5 timeouts in 10,000: 10,000); intent first makes 0; a balanced double-entry ledger"


async def wallet_flow(page):
    await page.goto(BASE + "/system-design/digital-wallet", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Move money between wallets safely")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("50,000/s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("One machine can't move it all")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("1,000%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Shard by wallet, transfer as a saga")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("50%", timeout=8000)
    shards = page.locator("section.try", has=page.locator("#ctl-shards"))
    await set_range(page, "#ctl-shards", 40)
    await expect(shards.locator(".try-readout")).to_contain_text("25%")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Keep the events, derive the balance")
    await expect(page.locator("[data-node='log'] .tx-ev-cap")).to_contain_text("balance")
    return "Wallet lesson: 50,000 transfers a second; one database is 1,000% busy; 20 shards are 50% busy (40: 25%); balances replayed from the event log"


async def exchange_flow(page):
    await page.goto(BASE + "/system-design/stock-exchange", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Match a buy and a sell in microseconds")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("136,752/s")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Too slow, and not fair")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("2,735%", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("An order book in memory, one thread a stock")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("3.4%", timeout=8000)
    await expect(page.locator("[data-node='engine'] .tx-ob-row")).to_have_count(6)
    hot = page.locator("section.try", has=page.locator("#ctl-hotSharePct"))
    await set_range(page, "#ctl-hotSharePct", 50)
    await expect(hot.locator(".try-readout")).to_contain_text("34%")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Tell everyone at once")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("342 million/s", timeout=8000)
    return "Exchange lesson: 136,752 orders a second at the open; matching by query is 2,735% busy; in memory the busiest stock's thread is 3.4% busy (50% of orders: 34%); multicast instead of 342 million messages a second"


async def subject_page(page):
    await page.goto(BASE + "/system-design", wait_until="load")
    await expect(page.get_by_text("59 lessons in 13 modules · 59 open now")).to_be_visible()
    await page.goto(BASE + "/system-design/cdn", wait_until="load")
    await expect(page.get_by_text("59 of 59 open")).to_be_visible()
    return "System Design lists 59 lessons in 13 modules, 59 open"


# Written Networks lessons, in order; Load balancers (shared with System Design) is open as well.
NET_LESSONS = ["osi-model", "tcp-ip-model", "ip-addressing", "subnetting", "arp", "dhcp", "tcp-vs-udp", "handshake", "ports-sockets", "dns", "http", "tls", "switches-routers", "routing", "nat", "firewalls", "proxies-vpns", "latency", "bandwidth"]


async def net_flow(page):
    await page.goto(BASE + "/networks", wait_until="load")
    await expect(page.get_by_text(f"20 lessons in 6 modules · {len(NET_LESSONS) + 1} open now")).to_be_visible()
    await expect(page.locator("main a[href='/system-design/load-balancing']").first).to_be_visible()
    await page.goto(BASE + "/networks/osi-model", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Seven layers, one message")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("3,000 bytes")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Down the stack, a header at each layer")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("1,518 bytes", timeout=8000)
    await expect(page.locator("[data-node='frame'] .tx-env-row.new")).to_have_count(1, timeout=8000)
    for _ in range(4):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Every segment pays for its headers")
    size = page.locator("section.try", has=page.locator("#ctl-payloadBytes"))
    await set_range(page, "#ctl-payloadBytes", 100)
    await expect(size.locator(".try-readout")).to_contain_text("37%")
    res = await page.goto(BASE + "/networks/osi-model/cheatsheet", wait_until="load")
    assert res and res.status == 200, "osi cheatsheet"
    return f"Networks lists 20 lessons in 6 modules, {len(NET_LESSONS) + 1} open, with Load balancers linking to System Design; the OSI lesson wraps a 3,000-byte message into 1,518-byte frames, and a 100-byte message spends 37% on headers"


async def net_tcpip_flow(page):
    await page.goto(BASE + "/networks/tcp-ip-model", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("The four layers that ship")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("4")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(3):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("A router only climbs two layers")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("13", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("End to end, or hop by hop")
    hops = page.locator("section.try", has=page.locator("#ctl-hops"))
    await set_range(page, "#ctl-hops", 70)
    await expect(hops.locator(".try-readout")).to_contain_text("TTL ends at 0")
    await expect(page.locator("[data-node='tally']")).to_contain_text("packet dropped")
    return "TCP/IP lesson: 4 layers; 12 routers mean 13 fresh Ethernet headers; at 70 routers the TTL runs out and the packet is dropped"


async def net_ip_flow(page):
    await page.goto(BASE + "/networks/ip-addressing", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Where on the internet?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("192.168.1.42")
    await expect(page.locator("[data-node='bits'] .tx-ip-cap")).to_have_text("mask 255.255.255.0 · network 192.168.1.0/24")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(3):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("The prefix sets the network's size")
    size = page.locator("section.try", has=page.locator("#ctl-prefixLen"))
    await set_range(page, "#ctl-prefixLen", 26)
    await expect(size.locator(".try-readout")).to_contain_text("62")
    await expect(page.locator("[data-node='bits'] .tx-ip-cap")).to_have_text("mask 255.255.255.192 · network 192.168.1.0/26")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Running out, and IPv6")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("3.4 × 10^38", timeout=8000)
    return "IP addressing lesson: 192.168.1.42/24 in bits; a /26 leaves 62 devices with mask 255.255.255.192; IPv6 has 3.4 × 10^38 addresses"


async def net_subnet_flow(page):
    await page.goto(BASE + "/networks/subnetting", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Same street or across town?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-node='split'] .tx-sn-cap")).to_have_text("same subnet: A sends straight to B")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("4", timeout=8000)
    await expect(page.locator("[data-node='split'] .tx-sn-cap")).to_have_text("different subnets: A sends it to the router")
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Same street or across town?")
    host = page.locator("section.try", has=page.locator("#ctl-hostB"))
    await set_range(page, "#ctl-hostB", 50)
    await expect(host.locator(".try-readout")).to_contain_text("router hops: 0")
    await expect(page.locator("[data-node='split'] .tx-sn-cap")).to_have_text("same subnet: A sends straight to B")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("/21", timeout=8000)
    return "Subnetting lesson: a /26 cuts the block into 4 and puts B at .100 behind the router; B at .50 shares A's subnet; 2,000 devices fit a /21"


async def net_arp_flow(page):
    await page.goto(BASE + "/networks/arp", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Who has 192.168.1.1?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-node='arp'] .tx-arp-row")).to_have_text("192.168.1.1 → ?")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Ask everyone, hear from one")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("19", timeout=8000)
    await expect(page.locator("[data-node='arp'] .tx-arp-row")).to_have_text("192.168.1.1 → 02:aa:bb:cc:dd:01", timeout=8000)
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Why every device caches")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("11,400/min", timeout=8000)
    devices = page.locator("section.try", has=page.locator("#ctl-devices"))
    await set_range(page, "#ctl-devices", 101)
    await expect(devices.locator(".try-readout")).to_contain_text("60,000")
    return "ARP lesson: the question reaches 19 devices, the answer lands in the cache; with no cache 600 packets a minute mean 11,400 broadcast frames, 60,000 with 101 devices"


async def net_dhcp_flow(page):
    await page.goto(BASE + "/networks/dhcp", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("An address for a newcomer")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("None")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Discover, offer, request, acknowledge")
    await expect(page.locator("[data-node='dora'] .tx-dhcp-set b").first).to_have_text("192.168.1.101", timeout=10000)
    for _ in range(3):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Long leases run the pool dry")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("50%", timeout=8000)
    lease = page.locator("section.try", has=page.locator("#ctl-leaseHours"))
    await set_range(page, "#ctl-leaseHours", 24)
    await expect(lease.locator(".try-readout")).to_contain_text("67%")
    return "DHCP lesson: the phone starts with no IP, four messages later has 192.168.1.101; 4-hour leases fill half the café's pool, day-long leases refuse 67% of newcomers"


async def net_tcpudp_flow(page):
    await page.goto(BASE + "/networks/tcp-vs-udp", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Every byte, or right now?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("Nothing")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("98%", timeout=8000)
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("One lost packet holds up the rest")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("12%", timeout=8000)
    await expect(page.locator("[data-node='order'] .tx-ord-cap")).to_contain_text("resent 120 ms later", timeout=8000)
    rtt = page.locator("section.try", has=page.locator("#ctl-rttMs"))
    await set_range(page, "#ctl-rttMs", 200)
    await expect(rtt.locator(".try-readout")).to_contain_text("300 ms")
    return "TCP vs UDP lesson: at 2% loss UDP delivers 98%; each loss stalls TCP 120 ms, freezing a call 12% of the time; a 200 ms round trip makes it 300 ms"


async def net_handshake_flow(page):
    await page.goto(BASE + "/networks/handshake", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Hello before the data")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-node='ladder'] .tx-lad-cap")).to_have_text("no connection yet")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-node='ladder'] .tx-lad-cap")).to_have_text("connected after 80 ms: one round trip", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("A round trip before the request")
    rtt = page.locator("section.try", has=page.locator("#ctl-rttMs"))
    await set_range(page, "#ctl-rttMs", 150)
    await expect(rtt.locator(".try-readout")).to_contain_text("300 ms")
    await expect(page.locator("[data-node='ladder'] .tx-lad-cap")).to_have_text("first byte of the page at 300 ms: two round trips")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Open once, ask many times")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("45%", timeout=8000)
    return "Handshake lesson: connected after one 80 ms round trip; at 150 ms the first byte lands at 300 ms; reusing one connection makes 10 requests 45% faster"


async def net_ports_flow(page):
    await page.goto(BASE + "/networks/ports-sockets", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Which program gets this?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-node='server'] .tx-sock-cap")).to_have_text("3 programs listening, one port each")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("The client picks a port too")
    await expect(page.locator("[data-node='server'] .tx-sock-row.pick")).to_have_count(2, timeout=8000)
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("A client can run out of ports")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("43%", timeout=8000)
    conns = page.locator("section.try", has=page.locator("#ctl-connsPerSecond"))
    await set_range(page, "#ctl-connsPerSecond", 1000)
    await expect(conns.locator(".try-readout")).to_contain_text("53%")
    return "Ports lesson: 3 programs listening; two tabs told apart by source port; 200 new connections a second hold 43% of client ports, 1,000 a second make 53% fail"


async def net_dns_flow(page):
    await page.goto(BASE + "/networks/dns", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("From a name to an address")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-node='walk'] .tx-dns-cache span")).to_have_text("empty")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("170 ms", timeout=8000)
    await expect(page.locator("[data-node='walk'] .tx-dns-cache span")).to_have_text("www.example.com → 203.0.113.80 · 300 s", timeout=10000)
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("TTL: fast or fresh")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("99%", timeout=8000)
    ttl = page.locator("section.try", has=page.locator("#ctl-ttlSec"))
    await set_range(page, "#ctl-ttlSec", 30)
    await expect(ttl.locator(".try-readout")).to_contain_text("88%")
    return "DNS lesson: a cold walk takes 170 ms and fills the resolver's cache; a 300 s TTL answers 99% from the cache, 30 s only 88%"


async def net_http_flow(page):
    await page.goto(BASE + "/networks/http", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("One request or many at once?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("800 ms")
    await expect(page.locator("[data-node='load'] .tx-wf-row:not([hidden])")).to_have_count(1)
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(3):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("HTTP/3: the same streams over QUIC")
    await expect(page.locator("[data-node='load'] .tx-wf-row:not([hidden])")).to_have_count(3, timeout=8000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("240 ms")
    await page.keyboard.press("ArrowRight")
    files = page.locator("section.try", has=page.locator("#ctl-resources"))
    await set_range(page, "#ctl-resources", 90)
    await expect(files.locator(".try-readout")).to_contain_text("1600 ms")
    return "HTTP lesson: 30 files take 800 ms on HTTP/1.1, 240 ms on HTTP/3; 90 files take 1600 ms on HTTP/1.1"


async def net_tls_flow(page):
    await page.goto(BASE + "/networks/tls", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Private before the first byte")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-node='story']")).to_contain_text("readable text")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Prove who's on the other end")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("≤ 200 days", timeout=8000)
    await expect(page.locator("[data-node='story']")).to_contain_text("the chain checks out")
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Fewer round trips with each version")
    rtt = page.locator("section.try", has=page.locator("#ctl-rttMs"))
    await set_range(page, "#ctl-rttMs", 150)
    await expect(rtt.locator(".try-readout")).to_contain_text("600 ms")
    return "TLS lesson: plain HTTP is readable; certificates last at most 200 days and the chain checks out; at a 150 ms round trip TLS 1.2's first byte comes at 600 ms"


async def net_switch_flow(page):
    await page.goto(BASE + "/networks/switches-routers", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Next door or another network?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-node='table'] .tx-mac-now")).to_have_text("table empty: the switch knows nobody yet")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-node='table'] .tx-mac-now")).to_contain_text("A2 known, so port 2 only", timeout=10000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("One port, not all of them")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("23 times", timeout=8000)
    devices = page.locator("section.try", has=page.locator("#ctl-devices"))
    await set_range(page, "#ctl-devices", 4)
    await expect(devices.locator(".try-readout")).to_contain_text("67%")
    return "Switches lesson: the MAC table learns and stops flooding; a 24-port hub copies every frame 23 times, a 4-port one wastes 67% of its copies"


async def net_routing_flow(page):
    await page.goto(BASE + "/networks/routing", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Hop by hop across the world")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("A table of prefixes, longest match wins")
    await expect(page.locator("[data-node='table'] .tx-rt-cap")).to_have_text("198.51.100.200: 3 routes match, /25 is longest → R5", timeout=8000)
    dest = page.locator("section.try", has=page.locator("#ctl-destD"))
    await set_range(page, "#ctl-destD", 42)
    await expect(dest.locator(".try-readout")).to_contain_text("/24")
    await expect(page.locator("[data-node='table'] .tx-rt-cap")).to_contain_text("/24 is longest → R4")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Everything else: the default route")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("121 ms", timeout=8000)
    return "Routing lesson: .200 matches 3 routes and /25 wins; .42 goes via the /24; anywhere else takes the default route, 121 ms"


async def net_nat_flow(page):
    await page.goto(BASE + "/networks/nat", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Twenty devices, one address")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-node='table'] .tx-nat-ev")).to_have_text("out: 192.168.1.42:51000 becomes 203.0.113.10:40001", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("The table sends replies home")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("1.2%", timeout=8000)
    conns = page.locator("section.try", has=page.locator("#ctl-connsPerDevice"))
    await set_range(page, "#ctl-connsPerDevice", 200)
    await expect(conns.locator(".try-readout")).to_contain_text("323")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-node='table'] .tx-nat-ev")).to_have_text("in: to 203.0.113.10:22, no entry, dropped", timeout=8000)
    return "NAT lesson: the laptop's .42:51000 becomes .10:40001; 800 entries use 1.2% of the ports, 200 connections each caps it near 323 devices; unasked packets are dropped"


async def net_firewall_flow(page):
    await page.goto(BASE + "/networks/firewalls", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Who gets in?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("3")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Rules: allow or drop by address and port")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("200/min", timeout=8000)
    await expect(page.locator("[data-node='rules'] .tx-fw-rule:not([hidden])")).to_have_count(3)
    probes = page.locator("section.try", has=page.locator("#ctl-probesPerMin"))
    await set_range(page, "#ctl-probesPerMin", 3000)
    await expect(probes.locator(".try-readout")).to_contain_text("2,000")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Remember who asked")
    await expect(page.locator("[data-node='rules'] .tx-fw-rule:not([hidden])")).to_have_count(4, timeout=8000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("28,232 ports")
    return "Firewall lesson: 3 ports open with no firewall; rules drop 200 of 300 probes a minute (2,000 of 3,000); stateful adds a rule for replies instead of opening 28,232 ports"


async def net_vpn_flow(page):
    await page.goto(BASE + "/networks/proxies-vpns", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("A tunnel or a middleman?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("Unreachable")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-node='sees'] .tx-tun-sees span").first).to_have_text("only a tunnel to 198.51.100.20", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Full tunnel: everything via the office")
    vpn = page.locator("section.try", has=page.locator("#ctl-toVpnMs"))
    await set_range(page, "#ctl-toVpnMs", 200)
    await expect(vpn.locator(".try-readout")).to_contain_text("230 ms")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("A proxy: one app's middleman")
    await expect(page.locator("[data-node='sees'] .tx-tun-pkt")).to_contain_text("CONNECT example.com:443")
    return "Proxies and VPNs lesson: the office app is unreachable until the tunnel; the café sees only a tunnel; a VPN server 200 ms away makes the web 230 ms; the proxy carries CONNECT example.com:443"


async def net_latency_flow(page):
    await page.goto(BASE + "/networks/latency", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Where the milliseconds go")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("497 ms")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("70 ms", timeout=8000)
    dist = page.locator("section.try", has=page.locator("#ctl-distanceKm"))
    await set_range(page, "#ctl-distanceKm", 1000)
    await expect(dist.locator(".try-readout")).to_contain_text("10 ms")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(3):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Move closer, or ask less often")
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("68 ms", timeout=8000)
    return "Latency lesson: the page takes 497 ms from 7,000 km; 70 ms of it per round trip is fibre, 10 ms at 1,000 km; an edge 50 km away loads it in 68 ms"


async def net_bandwidth_flow(page):
    await page.goto(BASE + "/networks/bandwidth", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("A wide pipe, a slow trickle")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("2 min")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(3):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("A little loss, a big slowdown")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("5.6 Mbit/s", timeout=8000)
    await expect(page.locator("[data-node='pipe'] .tx-pipe-cap")).to_have_text("the narrowest limit wins: loss and round trip")
    rtt = page.locator("section.try", has=page.locator("#ctl-rttMs"))
    await set_range(page, "#ctl-rttMs", 10)
    await expect(rtt.locator(".try-readout")).to_contain_text("45 Mbit/s")
    return "Bandwidth lesson: 100 MB takes 2 min on a 100 Mbit/s plan from London; 0.1% loss at 80 ms allows 5.6 Mbit/s, 45 at 10 ms"


# Written Microservices lessons, in order; four more are System Design's own and open from the start.
MS_LESSONS = ["service-boundaries", "database-per-service", "sync-vs-async", "rest-vs-grpc", "service-discovery", "kafka-rabbitmq", "event-driven", "saga", "cqrs", "event-sourcing", "docker", "kubernetes", "service-mesh", "logging-monitoring", "distributed-tracing"]


async def ms_subject(page):
    await page.goto(BASE + "/microservices", wait_until="load")
    await expect(page.get_by_text(f"19 lessons in 6 modules · {len(MS_LESSONS) + 4} open now")).to_be_visible()
    for slug in ["monolith-vs-microservices", "api-gateway", "load-balancing", "retries-and-circuit-breakers"]:
        await expect(page.locator(f"main a[href='/system-design/{slug}']").first).to_be_visible()
    for slug in MS_LESSONS:
        await expect(page.locator(f"main a[href='/microservices/{slug}']").first).to_be_visible()
    await page.goto(BASE + "/", wait_until="load")
    await expect(page.locator(".s-microservices footer")).to_contain_text(f"{len(MS_LESSONS) + 4} of 19 open")
    return f"Microservices lists 19 lessons in 6 modules, {len(MS_LESSONS) + 4} open, four of them linking to System Design; Home's card says {len(MS_LESSONS) + 4} of 19 open"


async def ms_module1(page):
    await page.goto(BASE + "/microservices/service-boundaries", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Where to draw the lines")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    for tile, value in [("a", "3"), ("b", "60"), ("c", "9")]:
        await expect(page.locator(f"[data-tile='{tile}'] .tx-v")).to_have_text(value)
    await expect(page.locator("[data-node='week'] .tx-ms-chg-cap")).to_have_text("20 changes, each through all 3 layers: 60 deploys")
    items = page.locator("section.try", has=page.locator("#ctl-cartItems"))
    await set_range(page, "#ctl-cartItems", 10)
    await expect(items.locator(".try-readout")).to_contain_text("23")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Cut along what the business does")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("1.1", timeout=8000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("22")
    await expect(page.locator("[data-node='orders']")).to_be_visible()
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Lines in the wrong place")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("10", timeout=8000)
    await set_range(page, "#ctl-crossPct", 80)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("16", timeout=8000)
    await expect(page.locator("[data-node='week'] .tx-ms-chg-cap")).to_have_text("16 of 20 changes cross two areas: 36 deploys")
    res = await page.goto(BASE + "/microservices/service-boundaries/cheatsheet", wait_until="load")
    assert res and res.status == 200, "boundaries cheatsheet"
    await expect(page.get_by_text("60 deploys for 20 changes, against 22 split by capability")).to_be_visible()
    assert "{" not in await page.locator("main").inner_text(), "boundaries cheatsheet shows a raw placeholder"

    await page.goto(BASE + "/microservices/database-per-service", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Hands off my tables")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='c'] .tx-v")).to_have_text("8 ms")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("A rename breaks someone else")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("900", timeout=8000)
    await set_range(page, "#ctl-fixMin", 10)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("200", timeout=8000)
    await expect(page.locator("[data-node='data'] .tx-ms-sch-cap")).to_have_text("200 orders can't ship until the fix (10 min)")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(3):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("No more joins across services")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("30 ms", timeout=8000)
    await expect(page.locator("[data-node='support']")).to_be_visible()
    res = await page.goto(BASE + "/microservices/database-per-service/cheatsheet", wait_until="load")
    assert res and res.status == 200, "database cheatsheet"
    await expect(page.get_by_text("one column rename left 900 orders stuck over 45 minutes")).to_be_visible()
    assert "{" not in await page.locator("main").inner_text(), "database cheatsheet shows a raw placeholder"
    return "Microservices lessons 2-3: split by layer, 60 deploys and 9 calls; by capability, 1.1 services a change and 22 deploys; at 80% crossing, 16 two-team changes; a rename strands 900 orders, 200 with a 10-minute fix; asking both services takes 30 ms"


async def ms_cheatsheet(page, slug, text):
    res = await page.goto(BASE + f"/microservices/{slug}/cheatsheet", wait_until="load")
    assert res and res.status == 200, f"{slug} cheatsheet"
    await expect(page.get_by_text(text)).to_be_visible()
    assert "{" not in await page.locator("main").inner_text(), f"{slug} cheatsheet shows a raw placeholder"


async def ms_module2(page):
    await page.goto(BASE + "/microservices/sync-vs-async", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Wait for the reply, or move on?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("480 ms")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("A slow receipt breaks checkout")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("100%", timeout=8000)
    await set_range(page, "#ctl-emailMs", 1500)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("0%", timeout=8000)
    await expect(page.locator("[data-node='timeline'] .tx-ms-chn-cap")).to_have_text("1680 ms for one checkout")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Email down, orders still flowing")
    await expect(page.locator("[data-node='broker']")).to_contain_text("400 messages waiting", timeout=8000)
    await ms_cheatsheet(page, "sync-vs-async", "an outage of 10 minutes left 400 messages waiting and lost none")

    await page.goto(BASE + "/microservices/rest-vs-grpc", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Which wire between services?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator(".narr")).to_contain_text("500 times a second")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("47")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("20")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Protocol Buffers over HTTP/2")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("16", timeout=8000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("1")
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("One connection, one busy instance")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("100%", timeout=8000)
    await set_range(page, "#ctl-ordersInstances", 3)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("33%", timeout=8000)
    await expect(page.locator("[data-node='onwire'] .tx-ms-wire-cap")).to_have_text("one connection per Orders instance: 0 of 3 instances idle")
    await ms_cheatsheet(page, "rest-vs-grpc", "The example call is 47 bytes of JSON")

    await page.goto(BASE + "/microservices/service-discovery", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Where is Payments right now?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("24,000")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("A crashed instance stays listed")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("300", timeout=8000)
    await expect(page.locator("[data-node='p3']")).to_have_class(re.compile("tx-down"))
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Fresher lists cost lookups")
    await set_range(page, "#ctl-cacheSec", 1)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("107", timeout=8000)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("50")
    await ms_cheatsheet(page, "service-discovery", "failed 24,000 calls in the example")
    return "Microservices lessons 4, 5 and 7: a 2.5 s email times out every checkout, 1.5 s doesn't; 400 receipts wait out an outage; 47-byte JSON on 20 connections becomes 16 bytes on 1; one gRPC connection pins 100% on one instance, three spread 33%; a hard-coded address fails 24,000 calls, a crash 300, a 1 s cache 107"


async def ms_module3(page):
    await page.goto(BASE + "/microservices/kafka-rabbitmq", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Delete when done, or keep the log?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("0")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Kafka: append to a log, keep it")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("403,200", timeout=8000)
    await set_range(page, "#ctl-retentionDays", 30)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("1,728,000", timeout=8000)
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Partitions limit readers in a group")
    await set_range(page, "#ctl-consumers", 12)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("6", timeout=8000)
    await ms_cheatsheet(page, "kafka-rabbitmq", "403,200 messages for 7 days in the example")

    await page.goto(BASE + "/microservices/event-driven", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Say it once, let others react")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("4")
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Publish what happened")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("0", timeout=8000)
    for _ in range(2):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("How much should an event carry?")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("54 bytes", timeout=8000)
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("The same event, twice")
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("576", timeout=8000)
    await set_range(page, "#ctl-dupPct", 5)
    await expect(page.locator("[data-tile='b'] .tx-v")).to_have_text("2,880", timeout=8000)
    await page.locator("body").click(position={"x": 5, "y": 5})
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Remember what you've handled")
    await expect(page.locator("[data-tile='a'] .tx-v")).to_have_text("0", timeout=8000)
    await ms_cheatsheet(page, "event-driven", "1% of events delivered twice is 576 duplicates a day")
    return "Microservices lessons 9 and 10: RabbitMQ keeps 0 after reading, Kafka keeps 403,200 (1,728,000 for 30 days) and 12 consumers on 6 partitions leave 6 idle; Orders knows 4 services, then 0; a thin event is 54 bytes; 1% redelivery is 576 duplicate receipts a day (2,880 at 5%), and idempotent readers act on 0"


async def ms_module4(page):
    async def tile(t, text):
        await expect(page.locator(f"[data-tile='{t}'] .tx-v")).to_have_text(text, timeout=8000)

    async def go(n, title):
        await page.locator("body").click(position={"x": 5, "y": 5})
        for _ in range(n):
            await page.keyboard.press("ArrowRight")
        await expect(page.locator(".narr h2")).to_have_text(title)

    await page.goto(BASE + "/microservices/saga", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Undo it step by step")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await tile("a", "1,152")
    await set_range(page, "#ctl-shipFailPct", 10)
    await tile("a", "5,760")
    await set_range(page, "#ctl-shipFailPct", 2)
    await go(1, "Undo what's done, backwards")
    await tile("a", "0")
    await tile("b", "2,304")
    await go(3, "When the undo fails too")
    await tile("a", "48")
    await tile("c", "23")
    await set_range(page, "#ctl-outageMin", 120)
    await tile("c", "71")
    await ms_cheatsheet(page, "saga", "1,152 failed orders a day is 2,304 compensations in the example")

    await page.goto(BASE + "/microservices/cqrs", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("One model to write, another to read")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await tile("b", "4 min")
    await set_range(page, "#ctl-viewsPerMin", 20000)
    await tile("b", "13 min")
    await go(3, "Read models run behind")
    await tile("b", "25%")
    await set_range(page, "#ctl-lagMs", 2000)
    await tile("b", "100%")
    await go(1, "Show shoppers their own writes")
    await tile("a", "0%")
    await ms_cheatsheet(page, "cqrs", "500 ms of lag means 25% of shoppers miss their new order in the example")

    await page.goto(BASE + "/microservices/event-sourcing", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Keep every change, not the total")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await tile("a", "₹2,450")
    await go(2, "Rebuild by replaying")
    await tile("b", "400 ms")
    await set_range(page, "#ctl-eventCount", 50000)
    await tile("b", "1000 ms")
    await set_range(page, "#ctl-eventCount", 20000)
    await go(1, "Start from a saved total")
    await tile("a", "20 ms")
    await go(2, "Mistakes are new events")
    await tile("a", "₹1,730")
    await ms_cheatsheet(page, "event-sourcing", "20,000 of them take 400 ms in the example")
    return "Microservices lessons 11-13: 1,152 half-done orders a day (5,760 at 10%), 0 with 2,304 compensations, 23 refunds left for a person (71 after a 2-hour outage); 4 min of join work a minute (13 min at 20,000 views), 25% missing their order (100% at 2 s lag), 0% when shown the write's answer; ₹2,450 from events, 400 ms to replay (1000 ms for 50,000), 20 ms with snapshots, ₹1,730 after a correction"


async def ms_module5(page):
    async def tile(t, text):
        await expect(page.locator(f"[data-tile='{t}'] .tx-v")).to_have_text(text, timeout=8000)

    async def go(n, title):
        await page.locator("body").click(position={"x": 5, "y": 5})
        for _ in range(n):
            await page.keyboard.press("ArrowRight")
        await expect(page.locator(".narr h2")).to_have_text(title)

    await page.goto(BASE + "/microservices/docker", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Same box on a laptop and in production")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await tile("a", "3")
    await go(2, "Rebuild only what changed")
    await tile("a", "2 s")
    await tile("c", "80 s")
    await set_range(page, "#ctl-buildsPerDay", 200)
    await tile("c", "7 min")
    await go(2, "Give each container a limit")
    await tile("b", "0")
    await set_range(page, "#ctl-memLimitMb", 384)
    await tile("b", "6")
    await set_range(page, "#ctl-memLimitMb", 1024)
    await tile("b", "0")
    await tile("c", "14")
    await ms_cheatsheet(page, "docker", "killed with exit code 137 (128 + 9)")

    await page.goto(BASE + "/microservices/kubernetes", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Keep three running, whatever happens")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await tile("a", "2")
    await go(2, "It replaces what dies")
    await tile("b", "67%")
    await set_range(page, "#ctl-replicas", 1)
    await tile("b", "0%")
    await set_range(page, "#ctl-replicas", 3)
    await go(2, "Update without a gap")
    await tile("a", "3")
    await set_range(page, "#ctl-maxUnavailable", 2)
    await tile("a", "1")
    await ms_cheatsheet(page, "kubernetes", "a dead node's pods move after about 6 min by default (50 s to NotReady, then 5 min)")

    await page.goto(BASE + "/microservices/service-mesh", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Retries without touching the code")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await tile("a", "48")
    await go(2, "Retries and ejection, in the proxy")
    await tile("a", "0.8%")
    await set_range(page, "#ctl-badFailPct", 100)
    await tile("a", "3.7%")
    await go(2, "Send a few calls to the new version")
    await tile("b", "12")
    await set_range(page, "#ctl-canaryPct", 100)
    await tile("b", "240")
    await ms_cheatsheet(page, "service-mesh", "20% failing becomes 0.8%")
    return "Microservices lessons 15-17: 3 version differences; a code change rebuilds in 2 s, 80 s a day (7 min at 200 builds); a 384 MB limit is killed 6 times an hour, 14 fit at 1 GB; 2 of 3 copies by hand, 67% capacity left when a node dies (0% with one replica), never below 3 ready in an update (1 with 2 unavailable); 48 places become 1, 0.8% failing with retries (3.7% when the pod fails every call), 12 canary errors a minute (240 with all traffic)"


async def ms_module6(page):
    async def tile(t, text):
        await expect(page.locator(f"[data-tile='{t}'] .tx-v")).to_have_text(text, timeout=8000)

    async def go(n, title):
        await page.locator("body").click(position={"x": 5, "y": 5})
        for _ in range(n):
            await page.keyboard.press("ArrowRight")
        await expect(page.locator(".narr h2")).to_have_text(title)

    await page.goto(BASE + "/microservices/logging-monitoring", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("What happened, and is it bad?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await tile("a", "15")
    await go(1, "One place, structured lines")
    await tile("b", "15 GB")
    await set_range(page, "#ctl-linesPerRequest", 40)
    await tile("b", "120 GB")
    await go(3, "Page on what users feel")
    await tile("a", "0")
    await set_range(page, "#ctl-forMin", 1)
    await tile("a", "2")
    await ms_cheatsheet(page, "logging-monitoring", "5 min in the example finds the incident after 5 min, with false pages: 0")

    await page.goto(BASE + "/microservices/distributed-tracing", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Which hop made it slow?")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await tile("a", "1830 ms")
    await go(1, "Draw one request as a waterfall")
    await set_range(page, "#ctl-fraudMs", 100)
    await tile("a", "340 ms")
    await set_range(page, "#ctl-fraudMs", 1590)
    await go(2, "Read the staircase")
    await tile("b", "90 ms")
    await go(1, "Keep the traces that matter")
    await tile("a", "400")
    await set_range(page, "#ctl-samplePct", 20)
    await tile("a", "8,000")
    await ms_cheatsheet(page, "distributed-tracing", "1% keeps 400 of 40,000 slow traces in the example")
    return "Microservices lessons 18 and 19: 15 log files, 15 GB of logs a day (120 GB at 40 lines), 0 false pages with a 5-minute window (2 with 1 minute); a 1830 ms checkout (340 ms with a fast fraud check), 90 ms saved in parallel, 400 slow traces kept at 1% head sampling (8,000 at 20%)"


SQL_READY = ".sql-clauses, .sql-stage.empty .sql-stage-msg"
# Every written SQL lesson: slug, hook title, and what the stage says for the first task's starter.
SQL_LESSONS = [
    ("select", "Pick the columns you need", "FROM starts with every row of products: 15 rows."),
    ("app-and-database", "Ask, and the database answers", "FROM starts with every row of products: 15 rows."),
    ("where", "Only the rows that match", "FROM starts with every row of products: 15 rows."),
    ("null", "The value that isn't there", "FROM starts with every row of orders: 60 rows."),
    ("order-by", "Who comes first?", "FROM starts with every row of products: 15 rows."),
    ("distinct", "Every city, once", "FROM starts with every row of products: 15 rows."),
    ("limit-offset", "The top five, then the next", "FROM starts with every row of products: 15 rows."),
    ("aggregates", "How many, how much?", "FROM starts with every row of customers: 20 rows."),
    ("group-by", "Who spends the most?", "FROM starts with every row of orders: 60 rows."),
    ("having", "Only the big spenders", "FROM starts with every row of orders: 60 rows."),
    ("case-when", "Label every order", "FROM starts with every row of orders: 60 rows."),
    ("dates", "Sales by month", "FROM starts with every row of orders: 60 rows."),
    ("query-order", "Why WHERE can't see your alias", "FROM starts with every row of orders: 60 rows."),
    ("inner-join", "Whose order is this?", "FROM starts with every row of orders: 60 rows."),
    ("left-join", "Who never ordered?", "FROM joined customers and orders into 60 rows."),
    ("left-join-where", "Where did my NULL rows go?", "FROM joined customers and orders into 65 rows. 5 had no match in orders, so LEFT JOIN kept them with NULLs."),
    ("other-joins", "Every other way to join", "FROM joined warehouses and customers into 6 rows. 1 row of warehouses had no match, so it's left out. 14 rows of customers had no match, so they're left out."),
    ("row-explosion", "Why is revenue three times too big?", "FROM joined orders and order_items into 150 rows."),
    ("subqueries", "A query inside a query", "FROM starts with every row of products: 15 rows."),
    ("correlated-exists", "Does this customer have any orders?", "FROM starts with every row of customers: 20 rows."),
    ("cte", "Name a step, use it later", "WITH made a step called spend: 15 rows."),
    ("recursive-cte", "Walk the whole org chart", "FROM starts with every row of staff: 8 rows."),
    ("set-operations", "Stack two results together", "FROM starts with every row of orders: 60 rows."),
    ("window-basics", "Totals without losing the rows", "FROM starts with every row of products: 15 rows."),
    ("row-number", "Each customer's latest order", "FROM starts with every row of orders: 60 rows."),
    ("rank", "Who's tied for first?", "FROM starts with every row of products: 15 rows."),
    ("running-totals", "Revenue so far, day by day", "FROM starts with every row of orders: 60 rows."),
    ("lag-lead", "How long since the last order?", "FROM starts with every row of orders: 60 rows."),
    ("insert", "Add a new product", "FROM starts with every row of products: 15 rows."),
    ("update", "Change some rows, not all", "There's no WHERE, so UPDATE changes every row: all 15."),
    ("delete", "Remove only what you mean", "WHERE kept 1 of 20 rows."),
    ("upsert", "Insert it, or update it if it's there", "customers has 20 rows before the INSERT."),
    ("transactions", "All of it, or none of it", "The replay can't step through a transaction yet, so here's just its result."),
    ("create-table", "Make a new table", "CREATE TABLE made coupons with 1 column and no rows yet."),
    ("constraints", "Rules the table enforces", "CREATE TABLE made coupons with 2 columns and no rows yet."),
    ("foreign-keys", "No order without a customer", "CREATE TABLE made reviews with 3 columns and no rows yet."),
    ("alter-table", "Add a column later", "products has 5 columns and 15 rows."),
    ("create-index", "Find it without reading all", "FROM starts with every row of customers: 20 rows."),
    ("query-plan", "What Postgres actually did", "The replay can't read this query yet, so here's just its result."),
    ("composite-index", "Column order matters", "CREATE INDEX keeps viewed_at and customer_id sorted"),
    ("index-cost", "Faster reads, slower writes", "SELECT summarised 66 rows into one."),
    ("sql-injection", "Never glue input into SQL", "WHERE kept 1 of 20 rows."),
    ("n-plus-one", "One query, not fifty", "WHERE kept 4 of 150 rows."),
    ("two-users", "Two shoppers, one last lamp", "The replay can't fill in $1 yet, so here's just its result."),
    ("live-schema", "Change the table while it's busy", "SELECT picked id and total."),
    ("normalization", "One fact, one place", "UPDATE set city on 1 row."),
    ("many-to-many", "Orders, products and the table between", "SELECT picked name."),
    ("choosing-keys", "Which column makes a row unique?", "SELECT picked id and name."),
    ("views", "Save a query, or save its answer", "GROUP BY put the 151 rows into 15 groups, one per p.name."),
    ("drop-table", "Gone, and what goes with it", "FROM starts with every row of coupons: 0 rows."),
    ("truncate", "Empty it in one go", "FROM starts with every row of order_items: 150 rows."),
]


async def sql_ready(page):
    """Postgres has started in the page's worker (the stage alone can show before it has)."""
    await page.wait_for_selector(SQL_READY, timeout=30000)
    await expect(page.locator(".sql-status")).not_to_contain_text("Starting", timeout=30000)


async def type_sql(page, sql):
    await page.locator(".cm-content").click()
    await page.keyboard.press("Control+A")
    await page.keyboard.type(sql)


async def sql_subject(page):
    await page.goto(BASE + "/sql", wait_until="load")
    n = len(SQL_LESSONS)
    await expect(page.get_by_text(f"51 lessons in 10 modules · {n} open now")).to_be_visible()
    await page.goto(BASE + "/", wait_until="load")
    card = page.locator("article.s-sql")
    await expect(card.get_by_role("link", name=f"{n} of 51 open")).to_be_visible()
    return f"SQL lists 51 lessons in 10 modules, {n} open; its Home card links in"


async def sql_walkthrough(page):
    """Lesson 1's walkthrough: steps, the App panel, the requests scene, a prediction, a failing step, skipping, phone tabs."""
    await page.goto(BASE + "/sql/app-and-database", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Ask, and the database answers")
    walk = page.locator(".walk")
    await expect(walk.locator(".walk-count")).to_have_text("Step 1 of 8")
    await expect(walk.locator("[data-panel='database']")).to_contain_text("Wireless Earbuds", timeout=30000)
    await page.keyboard.press("ArrowRight")
    await expect(walk.locator("h3")).to_have_text("One request, one answer")
    await expect(walk.locator(".app-card")).to_have_count(12, timeout=15000)
    await expect(walk.locator(".app-more")).to_have_text("and 3 more")
    await expect(walk.locator(".req-count")).to_have_text("1 request sent")
    await walk.get_by_role("button", name="Step 5: An order points at its customer").click()
    await expect(walk.locator("[data-panel='result'] .walk-cover")).to_be_visible()
    await walk.get_by_role("button", name="1", exact=True).click()
    await expect(walk.locator(".walk-verdict")).to_contain_text("Right.")
    await expect(walk.locator("[data-panel='result']")).to_contain_text("Ishita Nair", timeout=15000)
    await walk.get_by_role("button", name="Next", exact=True).click()
    await expect(walk.locator("[data-panel='result'] .walk-fail")).to_contain_text("There's no column called nmae", timeout=15000)
    await walk.get_by_role("link", name="Skip to tasks").click()
    await expect(page).to_have_url(re.compile(r"#tasks$"))
    await page.set_viewport_size({"width": 390, "height": 844})
    await walk.get_by_role("button", name="Step 2: One request, one answer").click()
    # The step's requests scene is drawn in Database, so a phone opens there.
    await expect(walk.get_by_role("tab", name="Database")).to_have_attribute("aria-selected", "true")
    await expect(walk.locator("[data-panel='app']")).to_be_hidden()
    await walk.get_by_role("tab", name="App").click()
    await expect(walk.locator("[data-panel='app']")).to_be_visible()
    await expect(walk.locator("[data-panel='database']")).to_be_hidden()
    # Arrow keys move between tabs, as the ARIA tab pattern does.
    await page.keyboard.press("ArrowLeft")
    await expect(walk.get_by_role("tab", name="Result")).to_have_attribute("aria-selected", "true")
    await expect(walk.locator("[data-panel='result']")).to_be_visible()
    return "SQL lesson 1 walkthrough: → steps; 12 of 15 product cards and 1 request; the prediction covers the result until 1 is picked; the typo step shows the plain error; Skip to tasks; a phone opens the requests step on Database, tabs switch by click and arrow key"


async def sql_lessons(page):
    """Each later SQL lesson: the starter replays, a first run gets feedback, the solution solves task 1."""
    for slug, title, note in SQL_LESSONS[1:]:
        await page.goto(BASE + f"/sql/{slug}", wait_until="load")
        await expect(page.get_by_role("heading", level=1)).to_have_text(title)
        await page.wait_for_selector(".sql-clauses, .sql-stage.empty .sql-stage-msg", timeout=30000)
        await expect(page.locator(".sql-stage")).to_contain_text(note, timeout=10000)
        await page.get_by_role("button", name="Run", exact=True).click()
        await expect(page.locator(".fb-warn, .fb-error, .fb-ok")).to_be_visible(timeout=10000)
        await page.get_by_role("button", name="Show solution").click()
        await page.get_by_role("button", name="Put it in the editor").click()
        await page.get_by_role("button", name="Run", exact=True).click()
        await expect(page.locator(".fb-ok")).to_contain_text("Task solved", timeout=10000)
        res = await page.goto(BASE + f"/sql/{slug}/cheatsheet", wait_until="load")
        assert res and res.status == 200, f"{slug} cheatsheet"
    return f"SQL lessons {', '.join(s for s, _, _ in SQL_LESSONS[1:])}: starter replays, feedback, solution solves task 1, cheatsheet opens"


async def sql_meter(page):
    """LIMIT/OFFSET's setup builds page_views in the browser; the meter shows a deep OFFSET against keyset paging."""
    await page.goto(BASE + "/sql/limit-offset?step=deep-page", wait_until="load")
    walk = page.locator(".walk")
    await expect(walk.locator("h3")).to_have_text("A deep page reads everything it skips")
    await expect(walk.locator(".walk-meter [data-measure='read']")).to_contain_text("10,010", timeout=30000)
    await walk.get_by_role("button", name="Next", exact=True).click()
    await expect(walk.locator(".walk-meter [data-measure='read']")).to_contain_text("10 rows read", timeout=15000)
    await expect(walk.locator(".walk-meter")).to_contain_text("to return 10")
    return "LIMIT/OFFSET walkthrough: page_views is built in the browser; OFFSET 10000 reads 10,010 rows, keyset paging reads 10"


async def sql_report(page):
    """GROUP BY's walk draws the App panel's report, a bar per country; the dates lesson's clock reads UTC in the browser."""
    await page.goto(BASE + "/sql/group-by?step=per-country", wait_until="load")
    walk = page.locator(".walk")
    await expect(walk.locator("h3")).to_have_text("Count each country's customers")
    bars = walk.locator(".app-report li")
    await expect(bars).to_have_count(4, timeout=30000)
    await expect(bars.first.locator(".app-title")).to_have_text("India")
    await expect(bars.first.locator(".app-amount")).to_have_text("17")
    await expect(bars.first.locator(".app-bar-fill")).to_have_attribute("style", re.compile(r"width: 100%"))
    await expect(bars.nth(1).locator(".app-bar-fill")).to_have_attribute("style", re.compile(r"width: 6%"))
    # A browser in India, so a column that went back to a plain timestamp (and shifted with the browser) would fail.
    india = await page.context.browser.new_context(timezone_id="Asia/Kolkata")
    try:
        page = await india.new_page()
        await page.goto(BASE + "/sql/dates?step=two-kinds", wait_until="load")
        walk = page.locator(".walk")
        await expect(walk.locator("h3")).to_have_text("Two columns, two kinds of time")
        await expect(walk.get_by_text("2026-03-31 14:54:00").first).to_be_visible(timeout=30000)
    finally:
        await india.close()
    return "GROUP BY walkthrough: a report bar per country, India full width; dates: order 18 placed at 14:54 UTC, read from a browser in India"


async def sql_rewind(page):
    """Lesson 16's rewind: step 3's WHERE result sits in the Database panel, and the 10 rows ON brings back are marked."""
    await page.goto(BASE + "/sql/left-join-where?step=on-test", wait_until="load")
    walk = page.locator(".walk")
    await expect(walk.locator("h3")).to_have_text("Move the test into ON")
    rewind = walk.locator(".walk-rewind")
    await expect(rewind).to_contain_text("Step 3, Test the status in WHERE", timeout=30000)
    await expect(rewind.locator("tbody tr")).to_have_count(12)
    await expect(rewind.locator(".rewind-note")).to_have_text("Step 3 returned 12 rows; this step returns 22. 10 rows are new.")
    await expect(walk.locator("[data-panel='result'] tbody tr.m-new")).to_have_count(10)
    return "LEFT JOIN rewind: step 3's 12 rows beside the fix, the 10 new rows marked"


async def sql_beyond_replay(page):
    """A UNION step can't be replayed, so the Database panel says why and shows the orders table; NOT IN's rewind counts 4 new rows."""
    await page.goto(BASE + "/sql/set-operations?step=union", wait_until="load")
    walk = page.locator(".walk")
    await expect(walk.locator("h3")).to_have_text("UNION: in either")
    db = walk.locator("[data-panel='database']")
    await expect(db.locator(".walk-wait")).to_have_text("The replay can't follow UNION yet. These are the tables it reads.", timeout=30000)
    await expect(db.locator(".walk-table-name")).to_have_text("orders")
    await page.goto(BASE + "/sql/correlated-exists?step=not-exists-fix", wait_until="load")
    walk = page.locator(".walk")
    await expect(walk.locator(".rewind-note")).to_have_text("Step 5 returned 0 rows; this step returns 4. 4 rows are new.", timeout=30000)
    return "UNION step: the replay's reason above the orders table; NOT EXISTS rewind: 4 new rows after NOT IN's none"


async def sql_lanes(page):
    """Transactions' lanes: the same failing order kept halfway with no transaction, undone in one; Upserts' form shows the changed row."""
    await page.goto(BASE + "/sql/transactions?step=halfway", wait_until="load")
    walk = page.locator(".walk")
    await expect(walk.locator("h3")).to_have_text("A failure halfway, with and without a transaction")
    lanes = walk.locator(".walk-lanes")
    await expect(lanes.locator(".lane-stmt")).to_have_count(8, timeout=30000)
    await expect(lanes.locator(".lane-head")).to_have_text(["No transaction", "In a transaction"])
    await expect(lanes.locator(".lane-fail")).to_have_count(3)
    await expect(lanes.locator(".lane-stmt").nth(7)).to_contain_text("Rolled back")
    await expect(walk.locator("[data-panel='result']")).to_contain_text("39")
    await page.goto(BASE + "/sql/upsert?step=do-update", wait_until="load")
    form = page.locator(".walk .app-form")
    await expect(form).to_contain_text("Mysuru", timeout=30000)
    await expect(form).to_contain_text("Vihaan Rao")
    return "Transactions lanes: 8 statements, 3 failures, the late COMMIT rolled back, the half-order left with 39 lamps; Upserts: the form shows Vihaan in Mysuru"


async def sql_plan(page):
    """The plan scene, covered until its prediction is answered; a meter covered the same way; a write's meter."""
    await page.goto(BASE + "/sql/query-plan?step=join", wait_until="load")
    walk = page.locator(".walk")
    db = walk.locator("[data-panel='database']")
    await expect(db).to_contain_text("Answer the question above", timeout=60000)
    await walk.get_by_role("button", name="customers", exact=True).click()
    await expect(walk.locator(".walk-verdict")).to_contain_text("Right.")
    await expect(db.locator(".plan-node .plan-label")).to_have_text(["Hash Join", "Seq Scan on orders o", "Hash", "Seq Scan on customers c"], timeout=15000)
    await expect(db.locator(".plan-note")).to_contain_text("Read it from the bottom up")
    await page.goto(BASE + "/sql/create-index?step=index-read", wait_until="load")
    db = page.locator(".walk [data-panel='database']")
    await expect(db).to_contain_text("Answer the question above", timeout=60000)
    await page.locator(".walk").get_by_role("button", name="1", exact=True).click()
    await expect(db.locator("[data-measure='read']")).to_have_text("1 row read", timeout=15000)
    await page.goto(BASE + "/sql/index-cost?step=one-index", wait_until="load")
    await expect(page.locator(".walk [data-panel='database'] .meter-note")).to_have_text("Postgres went to a page 2,610 times to insert 1,000 rows.", timeout=60000)
    return "Plan scene: covered until customers is picked, then 4 nodes read from the bottom up; the index meter covered until 1 is picked, then 1 row read; the insert meter says 2,610 page visits to insert 1,000 rows"


async def sql_real_apps(page):
    """Module 9: a step sent with $1, the N+1 page's requests capped at 50, two checkouts' lanes, and CONCURRENTLY refused."""
    await page.goto(BASE + "/sql/sql-injection?step=parameter", wait_until="load")
    walk = page.locator(".walk")
    await expect(walk.locator(".walk-params")).to_have_text("Sent with $1 = “' OR '1'='1”", timeout=60000)
    await page.goto(BASE + "/sql/n-plus-one?step=n-plus-one", wait_until="load")
    walk = page.locator(".walk")
    await expect(walk.locator(".req-cap")).to_have_text("This page would send 61 requests; the walkthrough stops at 50.", timeout=60000)
    await expect(walk.locator(".req-more")).to_have_text("and 47 more like it")
    await page.goto(BASE + "/sql/two-users?step=lost-update", wait_until="load")
    lanes = page.locator(".walk .walk-lanes")
    await expect(lanes.locator(".lane-stmt")).to_have_count(6, timeout=60000)
    await expect(lanes.locator(".lane-head")).to_have_text(["Aarav's checkout", "Priya's checkout"])
    await expect(lanes.locator(".lane-stmt").nth(1).locator(".lane-ok")).to_have_text("Read stock = 1")
    await page.goto(BASE + "/sql/two-users?step=for-update", wait_until="load")
    await expect(page.locator(".walk .lane-wait")).to_have_text("Waits for 4", timeout=60000)
    await page.goto(BASE + "/sql/live-schema?step=concurrently", wait_until="load")
    await expect(page.locator(".walk [data-panel='result']")).to_contain_text("can't run inside a transaction block", timeout=60000)
    return "Injection: the step shows what $1 carried; N+1: 61 requests wanted, 50 sent, 47 folded; two users: 6 statements, the second checkout reads 1, FOR UPDATE waits for 4; CONCURRENTLY refused inside a transaction"


async def sql_designing(page):
    """Module 10: a lesson's setup table in the walk, a view's plan, a stale materialized view, and a wrong kind named."""
    await page.goto(BASE + "/sql/normalization?step=sheet", wait_until="load")
    walk = page.locator(".walk")
    await expect(walk.locator("[data-panel='database'] .walk-table-name")).to_have_text("order_sheet", timeout=60000)
    await page.goto(BASE + "/sql/views?step=view-plan", wait_until="load")
    db = page.locator(".walk [data-panel='database']")
    await expect(db.locator(".plan-node .plan-label")).to_have_text(["Subquery Scan on customer_totals", "HashAggregate", "Hash Right Join", "Seq Scan on orders o", "Hash", "Seq Scan on customers c"], timeout=60000)
    await page.goto(BASE + "/sql/views?step=stale", wait_until="load")
    result = page.locator(".walk [data-panel='result']")
    await expect(result).to_contain_text("in_the_copy", timeout=60000)
    await expect(result.locator("td")).to_have_text(["10", "11"])
    await page.goto(BASE + "/sql/views", wait_until="load")
    await sql_ready(page)
    await type_sql(page, "CREATE TABLE product_units AS SELECT p.name, sum(i.quantity) AS units FROM products p JOIN order_items i ON i.product_id = p.id GROUP BY p.name")
    await page.get_by_role("button", name="Run", exact=True).click()
    await expect(page.locator(".fb-warn, .fb-error")).to_contain_text("Your statement made product_units a table; the task asks for a view.", timeout=15000)
    return "Normalization shows its order_sheet; the view's plan scans orders and customers; the stale copy says 10 against 11; a table for a view is named"


async def sql_flow(page):
    await page.goto(BASE + "/sql/select", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Pick the columns you need")
    await page.wait_for_selector(SQL_READY, timeout=30000)
    await expect(page.locator(".sql-note")).to_have_text("FROM starts with every row of products: 15 rows.")
    await expect(page.locator(".sql-clauses button")).to_have_text(["FROM", "SELECT"])
    await expect(page.locator(".sql-status")).to_contain_text("runs in your browser")
    run = page.get_by_role("button", name="Run", exact=True)
    await run.click()
    await expect(page.locator(".fb-warn")).to_contain_text("Your result has 5 columns; this task wants 2.")
    await page.get_by_role("button", name="Show solution").click()
    await page.get_by_role("button", name="Put it in the editor").click()
    await run.click()
    await expect(page.locator(".fb-ok")).to_contain_text("Task solved")
    await expect(page.locator(".sql-tasks h3 small")).to_have_text("1 of 4 solved")
    await expect(page.locator(".sql-clauses button")).to_have_text(["FROM", "SELECT"])
    await page.locator(".fb-ok").get_by_role("button", name="Next task").click()
    await expect(page.locator(".sql-now p")).to_contain_text("name and city")
    await expect(page.locator(".sql-note")).to_have_text("FROM starts with every row of customers: 20 rows.", timeout=10000)
    await type_sql(page, "SELEC name FROM customers")
    await page.keyboard.press("Control+Enter")
    await expect(page.locator(".fb-error")).to_contain_text("There's a typo near SELEC")
    await expect(page.locator(".sql-stage")).to_contain_text("didn't run")
    await type_sql(page, "SELECT name, city FROM customers")
    await page.keyboard.press("Control+Enter")
    await expect(page.locator(".fb-ok")).to_contain_text("Task solved")
    await expect(page.locator(".sql-table-wrap").last).to_be_visible()
    await page.reload(wait_until="load")
    await page.wait_for_selector(SQL_READY, timeout=30000)
    await expect(page.locator(".sql-tasks h3 small")).to_have_text("2 of 4 solved")
    await expect(page.locator(".sql-now .eyebrow")).to_have_text("Task 3 of 4")
    return "SELECT lesson: starter replays FROM then SELECT; a wrong query gets column feedback; the solution and a typed answer solve tasks 1 and 2; a typo gets plain words; progress survives a reload"


async def sql_task_cards_flow(page):
    """A SQL task solved in its lesson comes back as a Practice card, solved again in the lesson's own database, and
    its link opens the lesson at that task."""
    await page.goto(BASE + "/practice", wait_until="load")
    await expect(page.get_by_role("heading", name="No cards yet")).to_be_visible(timeout=10000)
    await page.goto(BASE + "/sql/select", wait_until="load")
    await sql_ready(page)
    run = page.get_by_role("button", name="Run", exact=True)
    await run.click()
    await expect(page.locator(".fb-warn")).to_contain_text("this task wants 2")
    await page.get_by_role("button", name="Show solution").click()
    await page.get_by_role("button", name="Put it in the editor").click()
    await run.click()
    await expect(page.locator(".fb-ok")).to_contain_text("Task solved")
    await page.goto(BASE + "/practice", wait_until="load")
    # The walkthrough's first step has no question, so the solved task is the only card.
    await expect(page.get_by_role("heading", name="Due today: 1 card")).to_be_visible(timeout=10000)
    await page.get_by_role("button", name="Start review").click()
    card = page.locator(".px-task")
    await expect(card.locator(".eyebrow").first).to_have_text("Task · Pick the columns you need")
    await expect(card.locator(".sql-status")).not_to_contain_text("Starting", timeout=30000)
    # The starter is wrong: the lesson's feedback shows, and nothing is marked.
    await card.get_by_role("button", name="Run", exact=True).click()
    await expect(card.locator(".fb-warn")).to_contain_text("this task wants 2")
    await expect(card.locator(".px-verdict")).to_have_count(0)
    await type_sql(page, "SELECT name, price FROM products")
    await page.keyboard.press("Control+Enter")
    await expect(card.locator(".px-verdict")).to_contain_text("Solved.")
    link = page.get_by_role("link", name="Go to the lesson task")
    await expect(link).to_have_attribute("href", "/sql/select?task=names-prices")
    await link.click()
    # The lesson reads ?task=, then drops it; without it, it would open on task 2, the first unsolved one.
    await expect(page).to_have_url(re.compile(r"/sql/select$"))
    await sql_ready(page)
    await expect(page.locator(".sql-now .eyebrow")).to_have_text("Task 1 of 4")
    return "SQL task cards: a task solved in the lesson is the one card due; a wrong run gets the lesson's feedback unmarked; a right one is Solved; its link opens the lesson at task 1"


async def linux_task_cards_flow(page):
    """A Linux task solved in its lesson comes back as a Practice card, solved again in a machine of its own that keeps
    its state between commands, and its link opens the lesson at that task."""
    await page.goto(BASE + "/practice", wait_until="load")
    await expect(page.get_by_role("heading", name="No cards yet")).to_be_visible(timeout=10000)
    await page.goto(BASE + "/linux/file-system", wait_until="load")
    cmd = page.get_by_role("textbox", name="Command")
    await cmd.fill("cd /tmp && pwd")
    await cmd.press("Enter")
    await expect(page.locator(".sql-status")).to_have_text("That command solves the task.", timeout=10000)
    await page.goto(BASE + "/practice", wait_until="load")
    await expect(page.get_by_role("heading", name="Due today: 1 card")).to_be_visible(timeout=10000)
    await page.get_by_role("button", name="Start review").click()
    card = page.locator(".px-task")
    await expect(card.locator(".eyebrow").first).to_have_text("Task · One tree, starting at /")
    await expect(card.locator("details.px-files summary")).to_have_text("Files")
    cmd = card.get_by_role("textbox", name="Command")
    await expect(cmd).to_have_value("cd /tmp")
    # The starter moves but prints nothing: the lesson's feedback shows, and nothing is marked.
    await cmd.press("Enter")
    await expect(card.locator(".sql-status")).to_have_text("Not solved yet: the feedback below says why.")
    await expect(card.locator(".px-verdict")).to_have_count(0)
    # The card's machine kept the cd: pwd now prints /tmp and solves it.
    await cmd.fill("pwd")
    await cmd.press("Enter")
    await expect(card.locator(".px-verdict")).to_contain_text("Solved.")
    link = page.get_by_role("link", name="Go to the lesson task")
    await expect(link).to_have_attribute("href", "/linux/file-system?task=go-to-tmp")
    await link.click()
    # The lesson reads ?task=, then drops it; without it, it would open on task 2, the first unsolved one.
    await expect(page).to_have_url(re.compile(r"/linux/file-system$"))
    await expect(page.locator(".sql-now .eyebrow")).to_have_text("Task 1 of 4", timeout=10000)
    return "Linux task cards: a task solved in the lesson is the one card due; the starter gets feedback unmarked; pwd in the same machine is Solved; its link opens the lesson at task 1"


async def linux_task_cards_phone(page):
    """A Linux task card on a phone: wide output (ps aux) and the open file list scroll inside the card, never the page."""
    await page.set_viewport_size({"width": 390, "height": 844})
    await page.goto(BASE + "/practice", wait_until="load")
    await expect(page.get_by_role("heading", name="No cards yet")).to_be_visible(timeout=10000)
    await page.evaluate(
        """async () => {
            await new Promise((res, rej) => {
                const r = indexedDB.open("tintelix");
                r.onsuccess = () => { const db = r.result; const tx = db.transaction("prefs", "readwrite"); tx.objectStore("prefs").put({ key: "linux-tasks:linux-processes", value: ["api-pid"] }); tx.objectStore("prefs").put({ key: "linux-tasks:linux-environment", value: ["path-add"] }); tx.oncomplete = () => { db.close(); res(); }; tx.onerror = rej; };
                r.onerror = rej;
            });
        }"""
    )
    await page.reload(wait_until="load")
    await page.get_by_role("button", name="Start review").click()
    card = page.locator(".px-task")
    cmd = card.get_by_role("textbox", name="Command")
    await cmd.fill("ps aux")
    await cmd.press("Enter")
    await expect(card.locator(".term-log")).to_contain_text("COMMAND")
    await card.locator("details.px-files summary").click()
    fit = await page.evaluate(
        """() => {
            const term = document.querySelector('.px-task .term');
            const files = document.querySelector('.px-files[open]');
            return { page: document.documentElement.scrollWidth, term: term.scrollWidth - term.clientWidth, cardRight: document.querySelector('.px-task').getBoundingClientRect().right, files: files ? files.getBoundingClientRect().right : null };
        }"""
    )
    assert fit["page"] == 390, fit
    assert fit["cardRight"] <= 390, fit
    assert fit["files"] is not None and fit["files"] <= 390, fit
    # The next card's starter echoes $PATH: its feedback quotes one long word, which wraps rather than widening the page.
    await page.get_by_role("button", name="Skip this card").click()
    cmd = card.get_by_role("textbox", name="Command")
    await expect(cmd).to_have_value("echo $PATH")
    await cmd.press("Enter")
    await expect(card.locator(".sql-status")).to_have_text("Not solved yet: the feedback below says why.")
    wide = await page.evaluate("document.documentElement.scrollWidth")
    assert wide == 390, f"after echo $PATH the page is {wide} px wide"
    return f"Linux task card on a phone: page {fit['page']} px wide; ps aux scrolls {fit['term']} px inside the terminal; $PATH's feedback wraps"


async def sql_task_cards_phone(page):
    """A SQL task card on a phone: a wrong query whose rows hold long values shows the lesson's row comparison, which
    scrolls inside the feedback card rather than widening the page."""
    await page.set_viewport_size({"width": 390, "height": 844})
    await page.goto(BASE + "/practice", wait_until="load")
    await expect(page.get_by_role("heading", name="No cards yet")).to_be_visible(timeout=10000)
    await page.evaluate(
        """async () => {
            await new Promise((res, rej) => {
                const r = indexedDB.open("tintelix");
                r.onsuccess = () => { const db = r.result; const tx = db.transaction("prefs", "readwrite"); tx.objectStore("prefs").put({ key: "sql-tasks:sql-select", value: ["names-prices"] }); tx.oncomplete = () => { db.close(); res(); }; tx.onerror = rej; };
                r.onerror = rej;
            });
        }"""
    )
    await page.reload(wait_until="load")
    await page.get_by_role("button", name="Start review").click()
    card = page.locator(".px-task")
    await expect(card.locator(".sql-status")).not_to_contain_text("Starting", timeout=60000)
    await type_sql(page, "SELECT name, 'a very long text value that goes on and on and on and further still past the edge' AS price FROM products")
    await page.keyboard.press("Control+Enter")
    await expect(card.locator(".fb-rows").first).to_be_visible(timeout=15000)
    wide = await page.evaluate("document.documentElement.scrollWidth")
    assert wide == 390, f"with the row comparison showing the page is {wide} px wide"
    return f"SQL task card on a phone: a wrong query's row comparison scrolls inside the card; page {wide} px wide"


async def dsa_pattern_drill_flow(page):
    """Spot the pattern: reaching the pattern card of every lesson a statement offers unlocks it; the drill shows the
    statement under "DSA · Spot the pattern" (never its topic), and an answer names the right topic and the signal."""
    await page.goto(BASE + "/practice", wait_until="load")
    await expect(page.get_by_role("heading", name="No cards yet")).to_be_visible(timeout=10000)
    # spot-01 (Hashing) and spot-16 (Two pointers) offer exactly these four lessons.
    for slug in ["hashing", "two-pointers", "binary-search", "sliding-window"]:
        await page.goto(BASE + f"/dsa/{slug}#spot", wait_until="load")
        await expect(page.locator("section.dsa-card")).to_be_visible(timeout=15000)
        await page.wait_for_timeout(300)
    await page.goto(BASE + "/practice", wait_until="load")
    await expect(page.get_by_role("heading", name="Spot the pattern")).to_be_visible(timeout=10000)
    await expect(page.locator(".px-drill")).to_contain_text("2 problem statements unlocked")
    await page.get_by_role("button", name="Practise spotting patterns").click()
    await expect(page.get_by_text("Card 1 of 2")).to_be_visible()
    answers = {"In a list of 100,000 prices": ("Hashing", "hashing"), "Prices are listed from cheapest": ("Two pointers", "two-pointers")}
    seen = []
    for n in (1, 2):
        card = page.locator(".px-card")
        await expect(card.locator(".eyebrow")).to_have_text("DSA · Spot the pattern")
        await expect(card.locator(".px-opts button")).to_have_count(4)
        prompt = await card.locator(".px-q").inner_text()
        topic, slug = next(v for k, v in answers.items() if prompt.startswith(k))
        seen.append(topic)
        if n == 1:
            await card.get_by_role("button", name=topic, exact=True).click()
            await expect(card.locator(".px-verdict")).to_contain_text("Right.")
            await expect(card.locator(".px-verdict")).to_contain_text("The signal:")
            await expect(page.get_by_role("link", name="Go to the lesson step")).to_have_attribute("href", f"/dsa/{slug}#spot")
            await page.get_by_role("button", name="Next", exact=True).click()
        else:
            wrong = "Sliding window"
            await card.get_by_role("button", name=wrong, exact=True).click()
            await expect(card.locator(".px-verdict")).to_contain_text(f"Not quite: it's {topic}.")
            await page.get_by_role("button", name="Finish").click()
    assert sorted(seen) == ["Hashing", "Two pointers"], seen
    return f"Spot the pattern: four pattern cards reached unlock 2 statements; the drill shows each under DSA · Spot the pattern; a right pick shows the signal and links to {seen[0]}'s pattern card, a wrong one names the right topic"


async def _dsa_prediction_card(page, phone):
    """Answers hashing's buckets prediction wrongly in the lesson, which makes its card, then reviews it early."""
    if phone:
        await page.set_viewport_size({"width": 390, "height": 844})
    await page.goto(BASE + "/practice", wait_until="load")
    await expect(page.get_by_role("heading", name="No cards yet")).to_be_visible(timeout=10000)
    await page.goto(BASE + "/dsa/hashing#buckets", wait_until="load")
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=20000)
    await page.locator(".dsa-predict").get_by_role("button", name="Bucket 2", exact=True).click()
    await expect(page.locator(".dsa-predict .verdict")).to_contain_text("Not quite")
    # A missed answer comes back tomorrow, as every card does, so the card is reviewed early.
    await page.goto(BASE + "/practice", wait_until="load")
    await expect(page.get_by_role("heading", name="Nothing due today")).to_be_visible(timeout=10000)
    await page.get_by_role("button", name="Practise anyway").click()
    card = page.locator(".px-dsa")
    await expect(card).to_be_visible(timeout=15000)
    await expect(card.locator(".eyebrow").first).to_have_text("DSA · Hashing")
    await expect(card.locator(".dsa-scene")).to_have_attribute("data-site", re.compile(r".+"))
    await expect(card.locator(".dsa-scene .ts-main")).to_be_visible()
    frame = await card.locator(".dsa-scene").get_attribute("data-frame")
    note = await card.locator(".dsa-note").inner_text()
    await expect(card.get_by_text("Answer first: the code can give it away.")).to_be_visible()
    await expect(card.get_by_text("Next comes 1. Which bucket does it land in?")).to_be_visible()
    # The run's name waits for the answer: on some cards it names the tool the question asks for.
    await expect(card.locator(".px-dsa-run")).to_have_text(re.compile(r"^On "))
    widths = [await page.evaluate("document.documentElement.scrollWidth")]
    await card.get_by_role("button", name="Bucket 1, with 8", exact=True).click()
    await expect(card.locator(".px-verdict")).to_contain_text("Right: Bucket 1, with 8.")
    await expect(card.locator(".px-verdict")).to_contain_text("Next move: ")
    await expect(card.locator(".px-dsa-run")).not_to_have_text(re.compile(r"^On "))
    await expect(card.locator(".dsa-scene")).to_have_attribute("data-frame", str(int(frame) + 1))
    await expect(card.locator(".dsa-note")).not_to_have_text(note)
    await expect(card.locator(".dsa-code.covered")).to_have_count(0)
    await expect(card.locator(".dsa-code li.lit").first).to_be_visible()
    widths.append(await page.evaluate("document.documentElement.scrollWidth"))
    await expect(page.get_by_role("link", name="Go to the lesson step")).to_have_attribute("href", "/dsa/hashing#buckets")
    return widths


async def _dsa_bug_card(page, phone):
    """Reaches two pointers' inward step, which unlocks its Find the bug card, then reviews it: a wrong line, then the run."""
    if phone:
        await page.set_viewport_size({"width": 390, "height": 844})
    await page.goto(BASE + "/practice", wait_until="load")
    await expect(page.get_by_role("heading", name="No cards yet")).to_be_visible(timeout=10000)
    await page.goto(BASE + "/dsa/two-pointers#inward", wait_until="load")
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=20000)
    await page.wait_for_timeout(300)
    # Two pointers' other questions sit on later steps, so the bug card is today's only new card.
    await page.goto(BASE + "/practice", wait_until="load")
    await page.get_by_role("button", name="Start review").click()
    await expect(page.get_by_text("Card 1 of 1")).to_be_visible()
    card = page.locator(".px-bug")
    await expect(card).to_be_visible(timeout=15000)
    await expect(card.locator(".eyebrow").first).to_have_text("DSA · Two pointers")
    await expect(card.get_by_role("heading", name="Find the bug")).to_be_visible()
    await expect(card.locator(".px-dsa-run")).to_have_text("On 1, 3, 4, 6 → 8 it should return null.")
    await expect(card.get_by_role("button", name="Line 4: while (lo <= hi) {")).to_be_visible()
    widths = [await page.evaluate("document.documentElement.scrollWidth")]
    await card.get_by_role("button", name="Line 2: let lo = 0;").click()
    verdict = card.locator(".px-verdict")
    await expect(verdict.locator("b")).to_have_text("Not quite: it's line 4.")
    await expect(verdict).to_contain_text("You picked line 2: let lo = 0;")
    await expect(verdict.locator("del")).to_have_text("while (lo <= hi) {")
    await expect(verdict.locator("ins")).to_have_text("while (lo < hi) {")
    # The run starts on its first move on the changed line.
    await expect(card.locator(".dsa-scene")).to_have_attribute("data-site", "bad")
    await expect(card.locator(".dsa-scene .ts-main")).to_be_visible()
    await expect(card.locator(".px-bug-run .dsa-note")).to_contain_text("both point at position 2")
    await expect(card.locator(".dsa-code li.lit")).to_have_attribute("data-n", "4")
    await card.get_by_role("button", name="To the end").click()
    await expect(card.locator(".px-bug-end")).to_have_text("It returns [2, 2]; the right answer is null.")
    last = int(await card.locator(".dsa-scene").get_attribute("data-frame"))
    await card.get_by_role("button", name="Back a move").click()
    await expect(card.locator(".dsa-scene")).to_have_attribute("data-frame", str(last - 1))
    await expect(card.locator(".px-bug-end")).to_have_count(0)
    widths.append(await page.evaluate("document.documentElement.scrollWidth"))
    await expect(page.get_by_role("link", name="Go to the lesson step")).to_have_attribute("href", "/dsa/two-pointers#inward")
    return widths


async def dsa_bug_card_flow(page):
    """Find the bug: reaching the step that shows two pointers' code unlocks its bug card; a wrong tap gets the line, the fix and the buggy run."""
    await _dsa_bug_card(page, phone=False)
    return "Find the bug: two pointers' inward step unlocks its bug card; tapping line 2 says it's line 4 with the fix; the run starts on its first move on that line and ends returning [2, 2] for null"


async def dsa_bug_card_phone(page):
    """The same card on a phone: the code's long lines scroll inside their box, never the page."""
    widths = await _dsa_bug_card(page, phone=True)
    assert widths == [390, 390], widths
    return f"Find the bug on a phone: the page stays 390 px wide before and after the answer ({widths})"


async def _dsa_guided_card(page, phone):
    """Reaches two pointers' Your turn step, which unlocks its guided solve, then takes it through all seven checkpoints."""
    if phone:
        await page.set_viewport_size({"width": 390, "height": 844})
    await page.goto(BASE + "/practice", wait_until="load")
    await expect(page.get_by_role("heading", name="No cards yet")).to_be_visible(timeout=10000)
    await page.goto(BASE + "/dsa/two-pointers#practice", wait_until="load")
    await expect(page.get_by_text("Your turn").first).to_be_visible(timeout=20000)
    await page.wait_for_timeout(300)
    # Reaching Your turn unlocks the lesson's three questions, its bug card and, last, its guided solve.
    await page.goto(BASE + "/practice", wait_until="load")
    await page.get_by_role("button", name="Start review").click()
    for _ in range(4):
        # The bug card's code loads on demand: wait until a card's buttons are there before choosing.
        await page.locator(".px-bug button.px-line, .px-card .px-opts button").first.wait_for(timeout=15000)
        if await page.locator(".px-bug").count():
            await page.locator(".px-bug button.px-line").first.click()
        else:
            await page.locator(".px-card .px-opts button").first.click()
        await page.get_by_role("button", name="Next", exact=True).click()
    await expect(page.get_by_text("Card 5 of 5")).to_be_visible()
    g = page.locator(".px-guided")
    await expect(g).to_be_visible(timeout=15000)
    await expect(g.get_by_role("heading", name="Guided solve: Two Sum II - Input Array Is Sorted")).to_be_visible()
    step = g.locator(".px-guided-step")
    await expect(step).to_have_text("Step 1 of 7: Restate")
    widths = [await page.evaluate("document.documentElement.scrollWidth")]
    await g.get_by_role("button", name="Return two different positions whose numbers add up to the target, or nothing if no pair does.").click()
    await expect(g.locator(".px-verdict b")).to_have_text("Right.")
    await g.get_by_role("button", name="Next step").click()
    await expect(step).to_have_text("Step 2 of 7: Clarify")
    await g.get_by_role("button", name="If more than one pair fits, which should come back?").click()
    await g.get_by_role("button", name="Can one position be used twice?").click()
    await g.get_by_role("button", name="Check").click()
    await g.get_by_role("button", name="Next step").click()
    # A wrong edge case on purpose: the verdict names the right value.
    await expect(step).to_have_text("Step 3 of 7: Examples")
    await g.get_by_role("button", name="-1", exact=True).click()
    await expect(g.locator(".px-verdict b")).to_have_text("Not quite: it's null.")
    await g.get_by_role("button", name="Next step").click()
    await expect(g.locator(".px-guided-approach")).to_have_text("The brute force: Every pair")
    await g.get_by_role("button", name="O(n²)", exact=True).click()
    await g.get_by_role("button", name="Next step").click()
    await g.get_by_role("button", name="Two pointers", exact=True).click()
    await g.get_by_role("button", name="Next step").click()
    await expect(step).to_have_text("Step 6 of 7: Code")
    block = g.locator(".px-guided-block li")
    await expect(block).to_have_count(5)
    for _ in range(5):
        for k in range(1, 5):
            order = await block.evaluate_all("els => els.map((e) => Number(e.dataset.i))")
            if order[k] < order[k - 1]:
                await block.nth(k).locator("button.px-up").click()
    widths.append(await page.evaluate("document.documentElement.scrollWidth"))
    await g.get_by_role("button", name="Check").click()
    await expect(g.locator(".px-verdict b")).to_have_text("Right.")
    await g.get_by_role("button", name="Next step").click()
    await g.get_by_role("button", name="[2, 3]", exact=True).click()
    await expect(g.locator(".px-guided-end")).to_contain_text("6 of 7 right: you missed Examples.")
    await expect(g.get_by_role("link", name="Two Sum II - Input Array Is Sorted")).to_have_attribute("href", re.compile(r"two-sum-ii-input-array-is-sorted"))
    await expect(g.locator(".px-guided-run .dsa-scene .ts-main")).to_be_visible()
    await g.get_by_role("button", name="To the end").click()
    await expect(g.locator(".px-run-end")).to_have_text("It returns [2, 3].")
    widths.append(await page.evaluate("document.documentElement.scrollWidth"))
    await expect(page.get_by_role("link", name="Go to the lesson step")).to_have_attribute("href", "/dsa/two-pointers#practice")
    return widths


async def dsa_guided_card_flow(page):
    """Guided solve: reaching two pointers' Your turn step unlocks its guided solve; seven checkpoints, a miss named at the end."""
    await _dsa_guided_card(page, phone=False)
    return "Guided solve: two pointers' Your turn step unlocks it; restate, clarify, a missed edge case, brute force, pattern, the code put back in order and the test; 6 of 7 right names Examples, links Two Sum II and plays the run to [2, 3]"


async def dsa_guided_card_phone(page):
    """The same guided solve on a phone: the page never scrolls sideways, the code block included."""
    widths = await _dsa_guided_card(page, phone=True)
    assert widths == [390, 390, 390], widths
    return f"Guided solve on a phone: the page stays 390 px wide through the checkpoints, the code and the run ({widths})"


async def _lab_drag(page, src, dst, dx=0, dy=0):
    """Drags with the mouse from the middle of `src` to the middle of `dst` (or by dx, dy when dst is None)."""
    a = await src.bounding_box()
    x, y = a["x"] + a["width"] / 2, a["y"] + a["height"] / 2
    if dst is not None:
        b = await dst.bounding_box()
        tx, ty = b["x"] + b["width"] / 2, b["y"] + b["height"] / 2
    else:
        tx, ty = x + dx, y + dy
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(tx, ty, steps=10)
    await page.mouse.up()


async def lab_flow(page):
    """Design Lab: the starting design overloads; the lesson's design, built by dragging and with the panel, passes and is kept."""
    await page.goto(BASE + "/", wait_until="load")
    await page.get_by_role("navigation", name="Sections").get_by_role("link", name="Design Lab").click()
    await expect(page).to_have_url(re.compile(r"/lab$"))
    await page.get_by_role("link", name=re.compile("Recipe site: dinner rush")).click()
    await page.wait_for_selector(".lab-ready")
    canvas = page.get_by_role("group", name="Your design")
    box = lambda kind: canvas.locator(f'.lab-box[data-part="{kind}"]')
    status = page.get_by_role("status")
    await page.get_by_role("button", name="Run load").click()
    await expect(status).to_contain_text("Overloaded: App server, 394% busy.")
    palette = page.get_by_role("group", name="Add a part")
    # A part dragged from the palette lands where it's dropped.
    c = await canvas.bounding_box()
    b = await palette.get_by_role("button", name="Load balancer").bounding_box()
    await page.mouse.move(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2)
    await page.mouse.down()
    await page.mouse.move(c["x"] + 315, c["y"] + 70, steps=10)
    await page.mouse.up()
    await expect(box("lb")).to_have_count(1)
    # The box is centred on the drop, in canvas units: the canvas is drawn at `data-scale`, and its
    # 1 px border puts the drop a pixel up and left of the point aimed at.
    s = float(await canvas.locator(".lab-inner").get_attribute("data-scale"))
    at = await box("lb").evaluate("e => [parseFloat(e.style.left), parseFloat(e.style.top)]")
    want = ((315 - 1) / s - 95, (70 - 1) / s - 42)
    assert abs(at[0] - want[0]) <= 3 and abs(at[1] - want[1]) <= 3, (at, want, s)
    await palette.get_by_role("button", name="Cache").click()
    await expect(status).to_have_text("Changed since the last run")
    # A box moves where it's dragged, and a link is made by dragging from a handle onto a box.
    before = await box("cache").evaluate("e => e.style.top")
    await _lab_drag(page, box("cache"), None, 0, -40)
    assert await box("cache").evaluate("e => e.style.top") != before, "the cache didn't move"
    await _lab_drag(page, page.locator('.lab-handle[data-handle="users"]'), box("lb"))
    await expect(page.locator('.lab-wire[data-link="users>lb"]')).to_have_count(1)
    await expect(page.locator('.lab-wire[data-link="users>app"]')).to_have_count(0)
    await box("lb").click()
    await page.get_by_role("group", name="Sends requests to").get_by_role("button", name="App server").click()
    await box("app").click()
    await page.get_by_role("group", name="Sends requests to").get_by_role("button", name="Cache").click()
    for _ in range(4):
        await page.get_by_role("button", name="More app servers").click()
    await page.get_by_role("button", name="Run load").click()
    await expect(status).to_contain_text("✓ 8 machines")
    await expect(status).to_contain_text("Busiest: App server, 79% busy.")
    passed = page.get_by_role("region", name="Passed ✓")
    await expect(passed).to_be_visible()
    await expect(passed.get_by_role("group", name="The lesson's design").locator(".lab-box")).to_have_count(5)
    await expect(passed.get_by_role("link", name="Caching")).to_have_attribute("href", "/system-design/caching")
    await page.reload(wait_until="load")
    await page.wait_for_selector(".lab-ready")
    await expect(box("cache")).to_have_count(1)
    await expect(box("app")).to_contain_text("×5")
    await expect(page.get_by_role("region", name="Passed ✓")).to_be_visible()
    await page.get_by_role("region", name="Passed ✓").get_by_role("link", name="Back to Design Lab").click()
    await expect(page.get_by_role("link", name=re.compile("Recipe site: dinner rush")).locator(".lab-badge")).to_have_text("Passed ✓")
    return "Design Lab: the tab opens it; the starting design overloads (394%); a part drops from the palette where it's let go, a box moves and a link is made by dragging; the lesson's design passes on 8 machines; the design and the pass survive a reload and show on the Lab page"


async def lab_phone(page):
    """Design Lab on a phone: the canvas scrolls sideways inside the page, which never does; parts add and connect with buttons."""
    await page.set_viewport_size({"width": 390, "height": 844})
    await page.goto(BASE + "/lab/recipe-rush", wait_until="load")
    await page.wait_for_selector(".lab-ready")
    width = lambda: page.evaluate("document.documentElement.scrollWidth")
    widths = [await width()]
    scroller = page.get_by_role("group", name="Your design")
    await scroller.evaluate("e => { e.scrollLeft = 400; }")
    assert await scroller.evaluate("e => e.scrollLeft") > 0, "the canvas didn't scroll sideways"
    widths.append(await width())
    await _lab_drag(page, scroller.locator('.lab-box[data-part="db"]'), None, -30, 20)
    widths.append(await width())
    await page.get_by_role("group", name="Add a part").get_by_role("button", name="Load balancer").click()
    await scroller.locator('.lab-box[data-part="users"]').click()
    await page.get_by_role("group", name="Sends requests to").get_by_role("button", name="Load balancer").click()
    await scroller.locator('.lab-box[data-part="lb"]').click()
    await page.get_by_role("group", name="Sends requests to").get_by_role("button", name="App server").click()
    await page.get_by_role("button", name="Run load").click()
    await expect(page.get_by_role("status")).to_contain_text("Overloaded: App server, 394% busy.")
    widths.append(await width())
    assert widths == [390, 390, 390, 390], widths
    return f"Design Lab on a phone: the canvas scrolls sideways and a box drags while the page stays 390 px wide ({widths}); parts add and connect with buttons, and a run reports"


async def lab_more_flow(page):
    """Design Lab's PR 2 challenges: module order, shards pass Delivery tracking, one machine down and stale reads explained."""
    await page.goto(BASE + "/lab", wait_until="load")
    await page.wait_for_selector(".lab-card")
    titles = await page.locator(".lab-card-title").all_text_contents()
    assert titles[:5] == ["Exam results: 10 am", "Payments: a machine dies", "Recipe site: dinner rush", "Delivery tracking", "Wallet: never show an old balance"], titles
    canvas = page.get_by_role("group", name="Your design")
    box = lambda kind: canvas.locator(f'.lab-box[data-part="{kind}"]')
    sends = lambda: page.get_by_role("group", name="Sends requests to")
    status = page.get_by_role("status")

    async def balancer_in_front(apps):
        await page.get_by_role("group", name="Add a part").get_by_role("button", name="Load balancer").click()
        await box("users").click()
        await sends().get_by_role("button", name="Load balancer").click()
        await box("lb").click()
        await sends().get_by_role("button", name="App server").click()
        await box("app").click()
        for _ in range(apps - 1):
            await page.get_by_role("button", name="More app servers").click()

    await page.get_by_role("link", name=re.compile("Delivery tracking")).click()
    await page.wait_for_selector(".lab-ready")
    await balancer_in_front(10)
    await box("db").click()
    await page.get_by_role("button", name="More shards").click()
    await page.get_by_role("button", name="More shards").click()
    await expect(box("db")).to_contain_text("3 shards")
    await expect(box("db").locator(".lab-count")).to_have_text("×3")
    await page.get_by_role("button", name="Run load").click()
    await expect(status).to_contain_text("✗ 14 machines")
    await box("app").click()
    await page.get_by_role("button", name="Fewer app servers").click()
    await page.get_by_role("button", name="Run load").click()
    await expect(status).to_contain_text("✓ 13 machines")
    await expect(page.get_by_role("region", name="Passed ✓")).to_be_visible()

    await page.goto(BASE + "/lab/payments-failover", wait_until="load")
    await page.wait_for_selector(".lab-ready")
    await expect(page.get_by_role("list", name="Goals")).to_contain_text("Works with any one machine down")
    await balancer_in_front(3)
    await page.get_by_role("button", name="Run load").click()
    await expect(status).to_contain_text("✗ With the only load balancer down: users can't get in.")

    await page.goto(BASE + "/lab/wallet-fresh", wait_until="load")
    await page.wait_for_selector(".lab-ready")
    await page.get_by_role("group", name="Add a part").get_by_role("button", name="Cache").click()
    await box("app").click()
    await sends().get_by_role("button", name="Cache").click()
    await page.get_by_role("button", name="Run load").click()
    await expect(status).to_contain_text("✗ Some reads come from a cache, which can be a moment behind")
    # A change is saved at once: a box moved with the keyboard keeps its place through an immediate reload.
    await box("db").focus()
    await page.keyboard.press("Enter")
    before = await box("db").evaluate("e => parseFloat(e.style.top)")
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("ArrowDown")
    await page.reload(wait_until="load")
    await page.wait_for_selector(".lab-ready")
    await expect(box("db")).to_have_attribute("style", re.compile(rf"top: ?{int(before) + 20}px"))
    return "Design Lab, more challenges: the first five cards in module order; Delivery tracking fails on 14 machines and passes with 3 shards on 13; Payments names the lone balancer; Wallet flags reads from a cache; a keyboard move survives an immediate reload"


async def lab_final_flow(page):
    """Design Lab, the last three: a queue and workers send the emails; a gateway's limit stops the flood; the breaker keeps checkout up."""
    await page.goto(BASE + "/lab", wait_until="load")
    await page.wait_for_selector(".lab-card")
    titles = await page.locator(".lab-card-title").all_text_contents()
    assert titles[5:] == ["Order confirmations", "Public API: one client floods it", "Checkout: the partner slows down"], titles
    assert await page.get_by_text("on the way").count() == 0
    canvas = page.get_by_role("group", name="Your design")
    box = lambda kind: canvas.locator(f'.lab-box[data-part="{kind}"]')
    sends = lambda: page.get_by_role("group", name="Sends requests to")
    add = lambda name: page.get_by_role("group", name="Add a part").get_by_role("button", name=name).click()
    status = page.get_by_role("status")
    passed = page.get_by_role("region", name="Passed ✓")

    async def more(name, n):
        for _ in range(n):
            await page.get_by_role("button", name=f"More {name}").click()

    async def way_in(front):
        await add(front)
        kind = "lb" if front == "Load balancer" else "gateway"
        await box("users").click()
        await sends().get_by_role("button", name=front).click()
        await box(kind).click()
        await sends().get_by_role("button", name="App server").click()

    # Order confirmations: the email goes on a queue for three worker machines.
    await page.get_by_role("link", name=re.compile("Order confirmations")).click()
    await page.wait_for_selector(".lab-ready")
    palette = await page.get_by_role("group", name="Add a part").get_by_role("button").evaluate_all("bs => bs.map(b => b.querySelector('b').textContent)")
    assert palette == ["Load balancer", "App server", "Database", "Message queue", "Workers"], palette
    await way_in("Load balancer")
    await box("app").click()
    await more("app servers", 2)
    await page.get_by_role("button", name="Run load").click()
    await expect(status).to_contain_text("✗ p99")
    await add("Message queue")
    await box("app").click()
    await sends().get_by_role("button", name="Message queue").click()
    await add("Workers")
    await box("queue").click()
    await sends().get_by_role("button", name="Workers").click()
    await box("workers").click()
    await more("worker machines", 1)
    await page.get_by_role("button", name="Run load").click()
    await expect(status).to_contain_text("✗ Workers fall behind: 125% busy, so the queue grows without end")
    await more("worker machines", 1)
    await page.get_by_role("button", name="Run load").click()
    await expect(status).to_contain_text("✓ Every email is sent (500 a second)")
    await expect(passed).to_be_visible()

    # Public API: two gateways let the flood through until the limit is on.
    await page.goto(BASE + "/lab/api-flood", wait_until="load")
    await page.wait_for_selector(".lab-ready")
    await way_in("API gateway")
    await box("gateway").click()
    await more("API gateways", 1)
    await box("app").click()
    await more("app servers", 1)
    await page.get_by_role("button", name="Run load").click()
    await expect(status).to_contain_text("The flooding client's 20,000 a second all reached the app servers.")
    await expect(status).to_contain_text("✗ Serves")
    await box("gateway").click()
    await page.get_by_role("button", name="Limit each client to 100 a second").click()
    await expect(box("gateway")).to_contain_text("Limit on")
    await page.get_by_role("button", name="Run load").click()
    await expect(status).to_contain_text("✓ Serves 2,400 of 2,400 normal requests a second")
    await expect(status).to_contain_text("The flooding client got 100 a second; 19,900 a second were refused.")
    await expect(passed).to_be_visible()

    # Checkout: the partner is already there; the breaker answers checkouts with the fallback.
    await page.goto(BASE + "/lab/partner-breaker", wait_until="load")
    await page.wait_for_selector(".lab-ready")
    await expect(box("partner")).to_contain_text("Takes 2,000 ms")
    await way_in("Load balancer")
    await box("app").click()
    await more("app servers", 2)
    await page.get_by_role("button", name="Run load").click()
    await expect(status).to_contain_text("Overloaded: App server, 4,229% busy.")
    await page.get_by_role("button", name="Circuit breaker on calls to the payment partner").click()
    await page.get_by_role("button", name="Run load").click()
    await expect(status).to_contain_text("✓ Answers 3,000 of 3,000 a second (500 with the fallback)")
    await expect(passed).to_be_visible()
    await expect(box("partner")).to_contain_text("Not called")
    return "Design Lab, the last three: eight cards; Order confirmations fails p99 without a queue, falls behind on 2 workers and passes on 3; Public API lets the flood through until the gateway's limit is on, then passes; Checkout is 4,229% busy until the breaker answers 500 with the fallback"


async def site_search_flow(page):
    """Site search: Ctrl+K and / open it, Enter opens a result, Esc closes it, and / in the SQL editor stays a slash."""
    await page.goto(BASE + "/", wait_until="load")
    button = page.get_by_role("banner").get_by_role("button", name="Search")
    await expect(button).to_be_visible()
    await page.locator("body").click(position={"x": 5, "y": 400})
    await page.keyboard.press("Control+k")
    dialog = page.get_by_role("dialog", name="Search")
    await expect(dialog).to_be_visible()
    box = dialog.get_by_role("combobox", name="Search lessons, cheatsheets and challenges")
    await expect(box).to_be_focused()
    await expect(dialog.get_by_role("group", name="Try").get_by_role("button")).to_have_text(["p99", "LEFT JOIN", "Kafka", "binary search", "chmod"])
    await box.fill("p99")
    first = dialog.get_by_role("option").first
    await expect(first).to_have_attribute("aria-selected", "true")
    await expect(first.locator(".search-name")).to_contain_text("percentile", ignore_case=True)
    await expect(dialog.get_by_role("status")).to_contain_text("result")
    await page.keyboard.press("Enter")
    await page.wait_for_url(BASE + "/system-design/latency-percentiles")
    await expect(dialog).to_have_count(0)

    # On a lesson, / opens it and Esc closes it, handing focus back to the button.
    await page.locator("body").click(position={"x": 5, "y": 400})
    await page.keyboard.press("/")
    await expect(dialog).to_be_visible()
    await page.keyboard.press("Escape")
    await expect(dialog).to_have_count(0)
    await expect(button).to_be_focused()

    # In the SQL editor / is a character, not the shortcut.
    await page.goto(BASE + "/sql/select", wait_until="load")
    await sql_ready(page)
    await type_sql(page, "SELECT 4 / 2")
    await expect(dialog).to_have_count(0)
    await expect(page.locator(".cm-content")).to_contain_text("SELECT 4 / 2")

    # A click on the button, a word typed, a click on the result.
    await button.click()
    await box.fill("chmod")
    await dialog.get_by_role("option").first.click()
    await page.wait_for_url(BASE + "/linux/chmod")
    await expect(page.get_by_role("heading", level=1)).to_be_visible()
    return "Site search: Ctrl+K opens it with examples, p99 + Enter opens the latency lesson, / opens and Esc closes it, / in the SQL editor stays a slash, and chmod opens the chmod lesson"


async def site_search_phone(page):
    """Site search on a phone: the button shows its icon, the window fills the screen, and the page doesn't scroll sideways."""
    await page.set_viewport_size({"width": 390, "height": 844})
    await page.goto(BASE + "/", wait_until="load")
    button = page.get_by_role("banner").get_by_role("button", name="Search")
    await expect(button).to_be_visible()
    await expect(button.locator("span")).to_be_hidden()
    await button.click()
    dialog = page.get_by_role("dialog", name="Search")
    await expect(dialog).to_be_visible()
    await dialog.get_by_role("combobox").fill("load balanc")
    await expect(dialog.get_by_role("option").first).to_be_visible()
    box = await dialog.bounding_box()
    assert box and box["x"] == 0 and box["width"] == 390 and box["height"] == 844, box
    wide = await page.evaluate("document.documentElement.scrollWidth")
    assert wide == 390, f"with search open the page is {wide} px wide"
    await dialog.get_by_role("button", name="Close").click()
    await expect(dialog).to_have_count(0)
    wide = await page.evaluate("document.documentElement.scrollWidth")
    assert wide == 390, f"after search closes the page is {wide} px wide"
    return f"Site search on a phone: the button is an icon, the window fills the 390 x 844 screen, and the page stays 390 px wide"


async def components_fit(page):
    """Components fits the screen: no sideways scroll at phone or desktop width, every card inside, long numbers wrap."""
    widths = []
    for w, h in [(390, 844), (1440, 900)]:
        await page.set_viewport_size({"width": w, "height": h})
        await page.goto(BASE + "/components", wait_until="load")
        await expect(page.locator("article.comp").first).to_be_visible()
        fit = await page.evaluate("""() => ({
          page: document.documentElement.scrollWidth,
          cards: Math.max(...[...document.querySelectorAll('article.comp')].map(a => a.getBoundingClientRect().right)),
        })""")
        assert fit["page"] == w, f"at {w} px the page is {fit['page']} px wide"
        assert fit["cards"] <= w, f"at {w} px a card reaches {fit['cards']} px"
        widths.append(fit["page"])
        if w == 390:
            card = page.locator("article#circuit-breaker")
            inside = await card.evaluate("""(a) => { const r = a.getBoundingClientRect(); return [...a.querySelectorAll('.comp-nums dd')].every(d => d.getBoundingClientRect().right <= r.right + 0.5); }""")
            assert inside, "a circuit breaker number runs past its card"
    return f"Components fits: {widths[0]} px on a phone and {widths[1]} px on desktop, every card inside, long numbers wrap"


async def linux_walk_phone(page):
    """Linux walkthroughs on a phone: long commands and long prediction answers wrap, so no step makes the page wider than the screen."""
    await page.set_viewport_size({"width": 390, "height": 844})
    worst = {}
    for slug in ["pipes", "bash-scripting", "network-tools"]:
        await page.goto(BASE + f"/linux/{slug}", wait_until="load")
        walk = page.locator(".walk")
        await expect(walk.locator(".walk-count")).to_contain_text("Step 1 of")
        total = int((await walk.locator(".walk-count").inner_text()).split(" of ")[1])
        widths = []
        for i in range(total):
            await walk.locator(".walk-dots button").nth(i).click()
            await expect(walk.locator(".walk-count")).to_contain_text(f"Step {i + 1} of")
            widths.append(await page.evaluate("document.documentElement.scrollWidth"))
        worst[slug] = max(widths)
        assert worst[slug] == 390, f"/linux/{slug}: a step makes the page {worst[slug]} px wide (steps: {widths})"
    return f"Linux walkthroughs on a phone stay 390 px wide on every step ({worst})"


STAGE_CONTRAST_JS = """() => {
  const parse = (c) => { const m = /rgba?\\(([^)]+)\\)/.exec(c || ''); if (!m) return null; const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = ({ r, g, b }) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > 0.5) return c; } return { r: 255, g: 255, b: 255, a: 1 }; };
  const faded = (el) => { let o = 1; for (let e = el; e; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o < 0.9; };
  const out = [];
  for (const el of document.querySelectorAll('.tx-struct *')) {
    const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join('');
    if (!text) continue;
    const cs = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    if (cs.visibility === 'hidden' || !box.width || !box.height || faded(el)) continue;
    let fg, bg;
    if (el.closest('svg')) {
      fg = parse(cs.fill);
      const g = el.parentElement && el.parentElement.closest('g');
      const shape = g && [...g.children].find((c) => c.tagName === 'rect' || c.tagName === 'circle');
      bg = shape && cs.paintOrder.indexOf('stroke') !== 0 ? parse(getComputedStyle(shape).fill) : bgOf(el.closest('svg'));
    } else { fg = parse(cs.color); bg = bgOf(el); }
    if (!fg || !bg) continue;
    const size = parseFloat(cs.fontSize), bold = +cs.fontWeight >= 700;
    const need = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
    const r = ratio(fg, bg);
    if (r < need) out.push(`${el.tagName.toLowerCase()}.${(el.getAttribute('class') || '').split(' ')[0]} "${text.slice(0, 12)}" ${r.toFixed(2)}:1`);
  }
  return out;
}"""


async def dsa_stage_contrast(page):
    """DSA diagrams in both themes: every piece of text in the structure scene reads at 4.5:1 (3:1 when large) on what's behind it, at every step."""
    failures = []
    checked = 0
    for theme in ["warm", "blueprint"]:
        await page.goto(BASE + "/", wait_until="load")
        await page.evaluate(f"localStorage.setItem('tintelix-theme', '{theme}')")
        for slug in ["arrays-big-o", "hashing", "binary-search", "linked-lists", "binary-trees", "bfs-dfs", "dp-tables", "recursion"]:
            await page.goto(BASE + f"/dsa/{slug}", wait_until="load")
            await page.wait_for_selector(".tx-struct", timeout=15000)
            steps = await page.locator(".track .st").count()
            for i in range(steps):
                await page.locator(".track .st").nth(i).click()
                await page.wait_for_timeout(700)
                for f in await page.evaluate(STAGE_CONTRAST_JS):
                    failures.append(f"{theme} /dsa/{slug} step {i + 1}: {f}")
                checked += 1
    assert not failures, f"{len(failures)} low-contrast texts, e.g. " + "; ".join(sorted(set(failures))[:12])
    return f"DSA diagrams read in both themes: {checked} steps checked, no text under 4.5:1"


LESSON_MARKERS = {
    "system-design": "What the tail taught us",
    "sql": "Test every row",
    "apis": "The first digit says who acts",
    "linux": "grep prints the lines that match",
    "dsa": "Push: add at the end, bubble up",
}


async def lesson_split_flow(page):
    """Each lesson page downloads only its own lesson; other pages download none, even through link preloading."""
    # A lesson page's own scripts carry no other lesson.
    for path, other in [("/system-design/caching", "system-design"), ("/sql/select", "sql"), ("/dsa/binary-search", "dsa")]:
        html = urllib.request.urlopen(BASE + path).read().decode()
        for src in set(re.findall(r'src="(/_next/static/[^"]+\.js)"', html)):
            body = urllib.request.urlopen(BASE + src).read().decode()
            assert LESSON_MARKERS[other] not in body, f"{path} loads {src}, which holds another lesson ({LESSON_MARKERS[other]!r})"
    # Other pages download no lesson at all, counting what they preload behind their links.
    for path in ["/", "/system-design", "/cheatsheets", "/components"]:
        got = []

        def keep(r, got=got):
            got.append(r)

        page.on("response", keep)
        await page.goto(BASE + path, wait_until="load")
        await page.wait_for_timeout(3000)
        page.remove_listener("response", keep)
        for r in got:
            if not r.url.split("?")[0].endswith(".js"):
                continue
            body = await r.text()
            hits = [m for m in LESSON_MARKERS.values() if m in body]
            assert not hits, f"{path} downloaded {r.url.rsplit('/', 1)[-1]}, which holds lesson text {hits}"
    # The lesson is in the page's HTML, before any script: Google and a slow phone see it at once.
    html = urllib.request.urlopen(BASE + "/system-design/caching").read().decode()
    before_data = html.split("self.__next_f", 1)[0]
    assert "The database is drowning" in before_data, "caching's first step isn't in its HTML"
    assert 'hidden id="S:' not in html, "caching's lesson is sent as a placeholder and a later swap, not written into the page"
    # Moving on with the sidebar: the page never goes blank, a lesson pointed at first arrives at once, and going back
    # finds the last one.
    await page.goto(BASE + "/sql/select", wait_until="load")
    await page.wait_for_selector(SQL_READY, timeout=15000)
    await expect(page.locator(".lesson-head h1")).to_have_text("Pick the columns you need")
    link = page.locator(".side a[href='/sql/where']")
    await link.hover()
    await page.wait_for_timeout(500)
    await page.evaluate("""() => { window.__blank = false; new MutationObserver(() => { if (!document.querySelector('.lesson-head h1')) window.__blank = true; }).observe(document.body, { subtree: true, childList: true }); }""")
    started = time.monotonic()
    await link.click()
    await expect(page).to_have_url(BASE + "/sql/where")
    await expect(page.locator(".lesson-head h1")).to_have_text("Only the rows that match")
    took = time.monotonic() - started
    await page.wait_for_selector(SQL_READY, timeout=15000)
    assert not await page.evaluate("window.__blank"), "the page went blank while moving to the next lesson"
    assert took < 2, f"the next lesson took {took:.1f}s to show though it was fetched early"
    await page.go_back()
    await expect(page).to_have_url(BASE + "/sql/select")
    await expect(page.locator(".lesson-head h1")).to_have_text("Pick the columns you need")
    await page.wait_for_selector(SQL_READY, timeout=15000)
    # A step link from another page opens the lesson at that step, even when its file arrives after the move.
    await page.goto(BASE + "/dsa/which-pattern", wait_until="load")
    yes = page.locator(".which-q").get_by_role("button", name="Yes", exact=True)
    for _ in range(3):
        await yes.click()
    await expect(page.locator(".which-a h2")).to_have_text("Dijkstra's shortest path")
    await page.locator(".which-a a").click()
    # The lesson opens that step, then drops the #step from the address so a reload resumes as usual.
    await expect(page).to_have_url(re.compile(r"/dsa/dijkstra(#breaks)?$"))
    await page.wait_for_selector(DSA_READY, timeout=10000)
    await expect(page.locator(".narr h2")).to_have_text("A road that takes time away")
    await expect(page).to_have_url(BASE + "/dsa/dijkstra")
    # A lesson file that doesn't arrive: a way to try again, which works once the network is back.
    other = await page.context.browser.new_context(viewport={"width": 1440, "height": 900})
    try:
        p2 = await other.new_page()
        blocked = {"on": True}

        async def gate(route):
            resp = await route.fetch()
            if blocked["on"] and LESSON_MARKERS["dsa"] in await resp.text():
                await route.abort()
            else:
                await route.fulfill(response=resp)

        await p2.route("**/_next/static/**/*.js", gate)
        await p2.goto(BASE + "/dsa/binary-search", wait_until="load")
        await p2.wait_for_selector(DSA_READY, timeout=10000)
        await p2.locator(".side a[href='/dsa/heaps']").click()
        await expect(p2).to_have_url(BASE + "/dsa/heaps")
        alert = p2.locator(".lesson-failed[role='alert']")  # Next's route announcer is an alert too
        await expect(alert.locator("h2")).to_have_text("This lesson didn't load", timeout=10000)
        await expect(alert).to_contain_text("Check your connection, then try again.")
        blocked["on"] = False
        await alert.get_by_role("button", name="Try again").click()
        await p2.wait_for_selector(DSA_READY, timeout=10000)
        await expect(p2.locator(".lesson-head h1")).to_have_text("Always serve the smallest first")
    finally:
        await other.close()
    return "lesson pages load only their own lesson; other pages load none; moving, step links and a failed file all work"


async def progress_flow(page):
    """Your progress: a backup downloads with the lesson in it, start over clears it, the backup restores it, a wrong file is explained."""
    await page.goto(BASE + "/sql/select", wait_until="load")
    await page.wait_for_selector(SQL_READY, timeout=15000)
    await walk_reached(page, "sql-select", 0)
    await expect(page.locator(".side-note a")).to_have_attribute("href", "/progress")
    await page.goto(BASE + "/progress", wait_until="load")
    started = page.locator("xpath=//dt[text()='Lessons started']/following-sibling::dd")
    await expect(started).to_have_text("1", timeout=10000)
    async with page.expect_download() as info:
        await page.get_by_role("button", name="Download a backup").click()
    download = await info.value
    assert re.fullmatch(r"tintelix-progress-\d{4}-\d{2}-\d{2}\.json", download.suggested_filename), download.suggested_filename
    path = await download.path()
    data = json.loads(open(path).read())
    assert data["app"] == "tintelix" and data["version"] == 1 and any(p["lessonId"] == "sql-select" for p in data["progress"]), data.keys()
    await expect(page.get_by_text(re.compile(r"^Downloaded tintelix-progress-"))).to_be_visible()
    await page.get_by_role("button", name="Start over").click()
    await page.get_by_role("button", name="Clear everything").click()
    await expect(page.get_by_text("Cleared. This browser is starting fresh.")).to_be_visible()
    await expect(started).to_have_text("0")
    await page.get_by_label("Choose a backup file").set_input_files(path)
    await expect(page.get_by_text(re.compile(r"^Backup from "))).to_be_visible()
    await page.get_by_role("button", name="Add to this browser").click()
    await expect(page.get_by_text(re.compile(r"^Added\. This browser now has 1 lesson and "))).to_be_visible()
    await expect(started).to_have_text("1")
    await page.get_by_label("Choose a backup file").set_input_files({"name": "notes.json", "mimeType": "application/json", "buffer": b"not json"})
    await expect(page.get_by_text("That file isn't a Tintelix progress backup.")).to_be_visible()
    await expect(started).to_have_text("1")
    return "Your progress: download holds the lesson, start over clears it, restore brings it back, a wrong file is refused"


PREF_READ = r"""
async (key) => {
  const db = await new Promise((res, rej) => { const r = indexedDB.open("tintelix", 2); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const v = await new Promise((res) => { const r = db.transaction("prefs").objectStore("prefs").get(key); r.onsuccess = () => res(r.result ? r.result.value : null); });
  db.close();
  return v;
}
"""


async def progress_tabs_flow(page):
    """A restore or a start over in one tab reloads a lesson open in another, so its old ticks can't be written back."""
    lesson = page
    await lesson.goto(BASE + "/dsa/how-to-solve", wait_until="load")
    await lesson.wait_for_selector(DSA_READY, timeout=15000)
    await lesson.locator(".track .st").nth(7).click()
    await lesson.locator(".dsa-practice input").first.wait_for()
    await lesson.evaluate("window.__open = 1")
    prog = await page.context.new_page()
    await prog.goto(BASE + "/progress", wait_until="load")
    ticks = ["valid-anagram", "group-anagrams", "top-k-frequent-elements"]
    backup = {"app": "tintelix", "kind": "progress-backup", "version": 1, "exportedAt": "2026-12-31T00:00:00.000Z", "progress": [], "prefs": [{"key": "dsa.leetcode", "value": ticks}], "attempts": [], "cards": []}
    await prog.get_by_label("Choose a backup file").set_input_files({"name": "b.json", "mimeType": "application/json", "buffer": json.dumps(backup).encode()})
    await prog.get_by_role("button", name="Add to this browser").click()
    await expect(prog.get_by_text(re.compile(r"^Added\."))).to_be_visible()
    # The lesson tab reloads by itself, then a tick there joins the restored ones instead of replacing them.
    await lesson.wait_for_function("() => window.__open === undefined", timeout=10000)
    await lesson.wait_for_selector(DSA_READY, timeout=15000)
    await lesson.locator(".track .st").nth(7).click()
    first = lesson.locator(".dsa-practice input").first
    await first.wait_for()
    if not await first.is_checked():
        await first.check()
    await lesson.wait_for_timeout(500)
    after_tick = await prog.evaluate(PREF_READ, "dsa.leetcode")
    assert all(t in after_tick for t in ticks) and len(after_tick) == 4, after_tick
    # Start over reloads it too: nothing comes back from its memory.
    await lesson.evaluate("window.__open = 1")
    await prog.get_by_role("button", name="Start over").click()
    await prog.get_by_role("button", name="Clear everything").click()
    await expect(prog.get_by_text("Cleared. This browser is starting fresh.")).to_be_visible()
    await lesson.wait_for_function("() => window.__open === undefined", timeout=10000)
    await lesson.wait_for_selector(DSA_READY, timeout=15000)
    await lesson.wait_for_timeout(500)
    assert await prog.evaluate(PREF_READ, "dsa.leetcode") is None
    await prog.close()
    return "a restore or start over in one tab reloads a lesson open in another; a tick there then joins the restored ones"


async def seo_flow(page):
    """What Google and chat apps see: robots, the sitemap, each page's tags and preview card, the 404 title, icons and manifest."""
    site = "https://tintelix-academy.vercel.app"
    robots = await (await page.request.get(BASE + "/robots.txt")).text()
    assert "Disallow: /sandbox/" in robots and f"Sitemap: {site}/sitemap.xml" in robots, robots
    sitemap = await (await page.request.get(BASE + "/sitemap.xml")).text()
    locs = re.findall(r"<loc>([^<]+)</loc>", sitemap)
    assert len(locs) >= 440 and len(set(locs)) == len(locs) and all(l.startswith(site + "/") for l in locs), len(locs)
    cards = []
    for path in ["/system-design/caching", "/sql/select/cheatsheet", "/lab/recipe-rush", "/practice"]:
        await page.goto(BASE + path, wait_until="load")
        meta = lambda key: page.locator(f'meta[property="{key}"], meta[name="{key}"]').first.get_attribute("content")
        for key in ["og:title", "og:description", "og:site_name", "og:image", "twitter:card"]:
            assert await meta(key), f"{path}: no {key}"
        assert await meta("twitter:card") == "summary_large_image"
        assert await meta("og:site_name") == "Tintelix"
        canonical = await page.locator('link[rel="canonical"]').get_attribute("href")
        assert canonical == site + path, f"{path}: canonical {canonical}"
        image = await meta("og:image")
        assert image.startswith(site + "/"), image
        res = await page.request.get(BASE + image[len(site):])
        body = await res.body()
        size = (int.from_bytes(body[16:20], "big"), int.from_bytes(body[20:24], "big"))
        assert res.status == 200 and res.headers["content-type"] == "image/png" and size == (1200, 630), (path, res.status, size)
        cards.append(image[len(site):])
    assert len(set(cards)) == 4, cards
    for path in ["/no-such-page", "/system-design/no-such-lesson"]:
        await page.goto(BASE + path, wait_until="load")
        assert await page.title() == "Page not found · Tintelix", (path, await page.title())
        await expect(page.get_by_text("The address may be mistyped, or the page may have moved.")).to_be_visible()
    for path in ["/apple-icon.png", "/favicon.ico", "/manifest.webmanifest", "/icons/192.png", "/icons/512.png"]:
        assert (await page.request.get(BASE + path)).status == 200, path
    return f"Google and sharing: robots, {len(locs)} pages in the sitemap, tags and 1200x630 cards on 4 page types, a 404 title, icons and manifest"


async def lab_free_flow(page):
    """Design Lab's free build: numbers react, a copied link opens the same design elsewhere, a different design is asked about, and a passed challenge carries over."""
    await page.context.grant_permissions(["clipboard-read", "clipboard-write"], origin=BASE)
    await page.goto(BASE + "/lab", wait_until="load")
    await page.get_by_role("link", name=re.compile("Free build")).click()
    await page.wait_for_selector(".lab-ready")
    results = page.get_by_role("region", name="Results")
    await expect(results).to_contain_text("Overloaded: App server")
    assert await page.get_by_role("button", name="Run load").count() == 0

    def helpers(pg):
        canvas = pg.get_by_role("group", name="Your design")
        box = lambda kind: canvas.locator(f'.lab-box[data-part="{kind}"]')
        sends = lambda: pg.get_by_role("group", name="Sends requests to")
        add = lambda name: pg.get_by_role("group", name="Add a part").get_by_role("button", name=name).click()
        return canvas, box, sends, add

    canvas, box, sends, add = helpers(page)
    await add("Load balancer")
    await box("users").click()
    await sends().get_by_role("button", name="Load balancer").click()
    await box("lb").click()
    await sends().get_by_role("button", name="App server").click()
    await box("app").click()
    await page.get_by_role("button", name="More app servers").click()
    await expect(results).to_contain_text("Serves 2,200 of 2,200 a second")
    await page.get_by_role("button", name="Every write sends an email").click()
    await expect(results).to_contain_text("email")
    await page.get_by_role("button", name="Copy link").click()
    manual = page.get_by_role("textbox", name="Copy this link")
    await expect(page.get_by_text("Link copied").or_(manual)).to_be_visible()
    url = await manual.input_value() if await manual.count() else await page.evaluate("navigator.clipboard.readText()")
    assert url.startswith(BASE + "/lab/build#v1~r2000w200h80e40~"), url

    # A fresh browser opens the link straight away and takes it off the address.
    other = await page.context.browser.new_context(viewport={"width": 1440, "height": 900})
    p2 = await other.new_page()
    await p2.goto(url, wait_until="load")
    await p2.wait_for_selector(".lab-ready")
    _, box2, _, _ = helpers(p2)
    await expect(box2("lb")).to_be_visible()
    await expect(p2.get_by_role("button", name="Every write sends an email")).to_have_attribute("aria-pressed", "true")
    await expect(p2).to_have_url(re.compile(r"/lab/build$"))
    # With a different design of its own, it asks; "Keep mine" keeps it, and a reload doesn't ask again.
    await p2.get_by_role("button", name="Start over").click()
    await p2.locator(".lab-confirm").get_by_role("button", name="Start over").click()
    await expect(box2("lb")).to_have_count(0)
    await p2.goto(url, wait_until="load")
    await p2.wait_for_selector(".lab-ready")
    ask = p2.get_by_role("group", name="Shared design")
    await expect(ask).to_contain_text("Open the shared design? It replaces the one on your canvas.")
    await ask.get_by_role("button", name="Keep mine").click()
    await expect(box2("lb")).to_have_count(0)
    await p2.reload(wait_until="load")
    await p2.wait_for_selector(".lab-ready")
    assert await p2.get_by_role("group", name="Shared design").count() == 0
    await other.close()

    # A passed challenge carries its design and traffic over.
    await page.goto(BASE + "/lab/partner-breaker", wait_until="load")
    await page.wait_for_selector(".lab-ready")
    await add("Load balancer")
    await box("users").click()
    await sends().get_by_role("button", name="Load balancer").click()
    await box("lb").click()
    await sends().get_by_role("button", name="App server").click()
    await box("app").click()
    for _ in range(2):
        await page.get_by_role("button", name="More app servers").click()
    await page.get_by_role("button", name="Circuit breaker on calls to the payment partner").click()
    await page.get_by_role("button", name="Run load").click()
    await page.get_by_role("link", name="Try it in free build").click()
    await page.wait_for_selector(".lab-ready")
    await page.get_by_role("group", name="Shared design").get_by_role("button", name="Open it").click()
    await expect(box("partner")).to_be_visible()
    await expect(page.get_by_role("button", name="Writes call a payment partner")).to_have_attribute("aria-pressed", "true")
    await expect(results).to_contain_text("(500 with the fallback)")
    return "Free build: numbers react with no Run button; a copied link opens the same design in a fresh browser and leaves the address; a different design is asked about and kept on \"Keep mine\", with no question after a reload; a passed Checkout opens in free build with its partner and breaker"


async def dsa_prediction_cards_flow(page):
    """A DSA prediction answered in its lesson comes back as a card on its paused frame, the code covered until answered."""
    await _dsa_prediction_card(page, phone=False)
    return "DSA prediction cards: hashing's buckets prediction, missed in the lesson, makes a card; the card draws its paused frame with the code covered; the right pick plays the next move and shows the code; its link opens the step"


async def dsa_prediction_cards_phone(page):
    """The same card on a phone: the stage, the code and the options never scroll the page sideways."""
    widths = await _dsa_prediction_card(page, phone=True)
    assert widths == [390, 390], widths
    return f"DSA prediction card on a phone: the page stays 390 px wide before and after the answer ({widths})"


async def sql_timeout(page):
    await page.goto(BASE + "/sql/select", wait_until="load")
    await sql_ready(page)
    await type_sql(page, "SELECT count(*) FROM generate_series(1, 10000000000)")
    await page.keyboard.press("Control+Enter")
    await expect(page.locator(".fb-error")).to_contain_text("took longer than 3 seconds", timeout=10000)
    await type_sql(page, "SELECT name, price FROM products")
    await page.keyboard.press("Control+Enter")
    await expect(page.locator(".fb-ok")).to_contain_text("Task solved", timeout=30000)
    return "a runaway query is stopped after 3 seconds, and the next run works"


async def sql_cheatsheet(page):
    res = await page.goto(BASE + "/sql/select/cheatsheet", wait_until="load")
    assert res and res.status == 200
    await expect(page.get_by_role("heading", level=1)).to_have_text("Pick the columns you need")
    await expect(page.locator(".sheet-syntax pre")).to_contain_text("FROM table_name;")
    await expect(page.get_by_role("heading", name="Watch out")).to_be_visible()
    return "SELECT cheatsheet shows the syntax card and the mistake to avoid"


async def api_subject(page):
    await page.goto(BASE + "/apis", wait_until="load")
    await expect(page.get_by_text("20 lessons in 5 modules · 20 open now")).to_be_visible()
    await expect(page.get_by_role("link", name="Ask the shop, not its database").first).to_have_attribute("href", "/apis/what-is-an-api")
    await page.goto(BASE + "/", wait_until="load")
    await expect(page.locator("article.s-apis").get_by_role("link", name="20 of 20 open")).to_be_visible()
    return "APIs lists 20 lessons in 5 modules, all 20 open; its Home card links in"


async def walk_reached(page, lesson_id, step, timeout=15000):
    """Waits until the device store has saved the walkthrough's furthest step, so Practice reads it. It never opens the
    database before the app has made it: opening a missing one would create it empty, without the app's tables.
    Each read is awaited in Python: wait_for_function would take the read's promise itself as a truthy answer."""
    read = """([id, step]) => indexedDB.databases().then(list => !list.some(d => d.name === 'tintelix') ? false : new Promise(done => {
            const r = indexedDB.open('tintelix');
            r.onsuccess = () => {
                const db = r.result;
                if (!db.objectStoreNames.contains('progress')) { db.close(); done(false); return; }
                const g = db.transaction('progress').objectStore('progress').get(id);
                g.onsuccess = () => { db.close(); done((g.result?.walkStep ?? -1) >= step); };
                g.onerror = () => { db.close(); done(false); };
            };
            r.onerror = () => done(false);
        }))"""
    deadline = asyncio.get_running_loop().time() + timeout / 1000
    while not await page.evaluate(read, [lesson_id, step]):
        if asyncio.get_running_loop().time() > deadline:
            raise PwTimeout(f"{lesson_id} never saved walkthrough step {step}")
        await asyncio.sleep(0.2)


async def api_practice_flow(page):
    """APIs questions unlock as the walkthrough is read: none before their step, one once step 6 is reached."""
    await page.goto(BASE + "/apis/what-is-an-api", wait_until="load")
    walk = page.locator(".walk")
    await expect(walk.locator(".walk-count")).to_have_text("Step 1 of 8", timeout=10000)
    await walk_reached(page, "api-what-is-an-api", 0)
    for _ in range(4):
        await page.keyboard.press("ArrowRight")
    await expect(walk.locator(".walk-count")).to_have_text("Step 5 of 8")
    await walk_reached(page, "api-what-is-an-api", 4)
    await page.goto(BASE + "/practice", wait_until="load")
    # This lesson's first question is on step 6.
    await expect(page.get_by_role("heading", name="No cards yet")).to_be_visible(timeout=10000)
    await page.goto(BASE + "/apis/what-is-an-api", wait_until="load")
    await expect(walk.locator(".walk-count")).to_have_text("Step 1 of 8", timeout=10000)
    # The server's page shows step 1 before the walkthrough is live; keys pressed before then do nothing, so press
    # until it answers, then the rest.
    for _ in range(100):
        await page.keyboard.press("ArrowRight")
        if await walk.locator(".walk-count").inner_text() == "Step 2 of 8":
            break
        await page.wait_for_timeout(100)
    for _ in range(4):
        await page.keyboard.press("ArrowRight")
    await expect(walk.locator(".walk-count")).to_have_text("Step 6 of 8")
    await walk_reached(page, "api-what-is-an-api", 5)
    await page.goto(BASE + "/practice", wait_until="load")
    await expect(page.get_by_role("heading", name="Due today: 1 card")).to_be_visible(timeout=10000)
    await page.get_by_role("button", name="Start review").click()
    card = page.locator(".px-session .px-card")
    await expect(card).to_contain_text("APIs")
    await expect(card).to_contain_text("staff table")
    return "APIs walkthrough: at step 5 Practice has no cards; at step 6 it offers that step's one question"


async def walk_reached_waits(page):
    """walk_reached really waits: on step 1 of a lesson it times out waiting for step 8, and it passes for step 1."""
    await page.goto(BASE + "/linux/file-system", wait_until="load")
    await walk_reached(page, "linux-file-system", 0)
    try:
        await walk_reached(page, "linux-file-system", 7, timeout=2000)
    except PwTimeout:
        return "walk_reached waits for the step, and gives up when it's never saved"
    raise AssertionError("walk_reached returned for a step that was never reached")


async def sql_practice_flow(page):
    """SQL questions unlock as the walkthrough is read: none on step 5, the lesson's first one once step 6 is open."""
    walk = page.locator(".walk")
    await page.goto(BASE + "/sql/app-and-database?step=foreign-key", wait_until="load")
    await expect(walk.locator(".walk-count")).to_have_text("Step 5 of 8", timeout=30000)
    await walk_reached(page, "sql-app-and-database", 4, timeout=30000)
    await page.goto(BASE + "/practice", wait_until="load")
    # This lesson's first question is on step 6, the misspelled column.
    await expect(page.get_by_role("heading", name="No cards yet")).to_be_visible(timeout=10000)
    await page.goto(BASE + "/sql/app-and-database?step=typo", wait_until="load")
    await expect(walk.locator(".walk-count")).to_have_text("Step 6 of 8", timeout=30000)
    await walk_reached(page, "sql-app-and-database", 5, timeout=30000)
    await page.goto(BASE + "/practice", wait_until="load")
    await expect(page.get_by_role("heading", name="Due today: 1 card")).to_be_visible(timeout=10000)
    await page.get_by_role("button", name="Start review").click()
    card = page.locator(".px-session .px-card")
    await expect(card).to_contain_text("SQL")
    await expect(card).to_contain_text("nmae instead of name")
    return "SQL walkthrough: on step 5 Practice has no cards; on step 6 it offers that step's one question"


async def linux_practice_flow(page):
    """Linux questions unlock as the walkthrough is read: none on step 3, the lesson's first one once step 4 is open."""
    term = page.locator(".walk [data-panel='terminal']")
    await page.goto(BASE + "/linux/file-system?step=where-you-start", wait_until="load")
    await expect(term).to_contain_text("/home/dev", timeout=15000)
    await walk_reached(page, "linux-file-system", 2)
    await page.goto(BASE + "/practice", wait_until="load")
    # This lesson's first question is on step 4, settings in /etc.
    await expect(page.get_by_role("heading", name="No cards yet")).to_be_visible(timeout=10000)
    await page.goto(BASE + "/linux/file-system?step=settings", wait_until="load")
    await expect(term).to_contain_text("shop-server", timeout=15000)
    await walk_reached(page, "linux-file-system", 3)
    await page.goto(BASE + "/practice", wait_until="load")
    await expect(page.get_by_role("heading", name="Due today: 1 card")).to_be_visible(timeout=10000)
    await page.get_by_role("button", name="Start review").click()
    card = page.locator(".px-session .px-card")
    await expect(card).to_contain_text("Linux")
    await expect(card).to_contain_text("a setting for the whole machine")
    return "Linux walkthrough: on step 3 Practice has no cards; on step 4 it offers that step's one question"


async def api_walkthrough(page):
    """Lesson 1's walkthrough: the worker takes over, a step's request really goes out, the reply and the page show."""
    sent: list[str] = []
    page.on("request", lambda r: sent.append(f"{r.method} {r.url}") if "/sandbox/api/" in r.url else None)
    # The reply can arrive before the arrow is pressed (the page may fetch step 2's request early), so collect from the start.
    replies: list = []
    page.on("response", lambda r: replies.append(r) if r.url.endswith("/sandbox/api/v1/products") else None)
    await page.goto(BASE + "/apis/what-is-an-api", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Ask the shop, not its database")
    await page.wait_for_function("navigator.serviceWorker.controller !== null", timeout=10000)
    walk = page.locator(".walk")
    await expect(walk.locator(".walk-count")).to_have_text("Step 1 of 8")
    await expect(walk.locator("[data-panel='api']")).to_contain_text("/v1/customers/{id}/orders")
    await page.keyboard.press("ArrowRight")
    for _ in range(150):
        if replies:
            break
        await page.wait_for_timeout(100)
    assert replies, "no reply to GET /sandbox/api/v1/products"
    res = replies[0]
    assert res.status == 200 and res.headers.get("content-type") == "application/json", (res.status, res.headers)
    assert (await res.json())["data"][0]["name"] == "Wireless Earbuds"
    await expect(walk.locator("[data-panel='response'] .api-status")).to_have_text("200 OK", timeout=15000)
    await expect(walk.locator("[data-panel='request']")).to_contain_text("GET /sandbox/api/v1/products HTTP/1.1")
    await expect(walk.locator(".app-card")).to_have_count(12)
    await walk.get_by_role("button", name="Step 4: Kabir's orders").click()
    await expect(walk.locator("[data-panel='response'] .walk-cover")).to_be_visible()
    await walk.get_by_role("button", name="7", exact=True).click()
    await expect(walk.locator(".walk-verdict")).to_contain_text("Right.")
    await expect(walk.locator(".app-list li")).to_have_count(7, timeout=15000)
    await walk.get_by_role("button", name="Next", exact=True).click()
    await expect(walk.locator("[data-panel='response'] .api-status")).to_have_text("404 Not Found", timeout=15000)
    await expect(walk.locator("[data-panel='response']")).to_contain_text("No product has id 99.")
    assert "GET " + BASE + "/sandbox/api/v1/products/99" in sent, sent
    return f"APIs lesson 1 walkthrough: the service worker takes over; {len(sent)} real requests to /sandbox/api (200 with JSON, 404 with problem details); 12 cards; the prediction covers the reply until 7 is picked"


async def api_tasks(page):
    """Lesson 1's tasks: a wrong request gets a diff, the solution solves it, the cheatsheet opens, and SQL still works."""
    await page.goto(BASE + "/apis/what-is-an-api", wait_until="load")
    await page.wait_for_function("navigator.serviceWorker.controller !== null", timeout=10000)
    send = page.get_by_role("button", name="Send", exact=True)
    await expect(send).to_be_enabled(timeout=15000)
    await expect(page.locator(".api-live")).to_have_count(0)
    async with page.expect_response(lambda r: r.url.endswith("/sandbox/api/v1/products/1")):
        await send.click()
    await expect(page.locator(".fb h3")).to_have_text("Check the body", timeout=10000)
    await expect(page.locator(".fb-diff")).to_contain_text('"id": 5,')
    await page.get_by_role("button", name="Show solution").click()
    await page.get_by_role("button", name="Put it in the editor").click()
    await send.click()
    await expect(page.locator(".fb-ok")).to_contain_text("Task solved", timeout=10000)
    await expect(page.get_by_text("1 of 4 solved")).to_be_visible()
    res = await page.goto(BASE + "/apis/what-is-an-api/cheatsheet", wait_until="load")
    assert res and res.status == 200
    await expect(page.locator(".sheet-syntax pre")).to_contain_text("GET /v1/customers/3/orders")
    await expect(page.get_by_text("Tintelix Shop API, a mock that runs in your browser")).to_be_visible()
    # The worker now controls the whole site; other pages must load and work as before.
    await page.goto(BASE + "/sql/select", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Pick the columns you need")
    await page.wait_for_selector(".sql-clauses, .sql-stage.empty .sql-stage-msg", timeout=30000)
    await page.get_by_role("button", name="Run", exact=True).click()
    await expect(page.locator(".fb-warn, .fb-error, .fb-ok")).to_be_visible(timeout=10000)
    return "APIs lesson 1 tasks: the starter gets a body diff, the solution solves task 1, the cheatsheet opens; SQL SELECT still loads and runs with the worker in place"


async def api_task_cards_flow(page):
    """An API task solved in its lesson comes back as a Practice card, sent again in the page against the lesson's
    shop, and its link opens the lesson at that task."""
    await page.goto(BASE + "/practice", wait_until="load")
    await expect(page.get_by_role("heading", name="No cards yet")).to_be_visible(timeout=10000)
    await page.goto(BASE + "/apis/what-is-an-api", wait_until="load")
    send = page.get_by_role("button", name="Send", exact=True)
    await expect(send).to_be_enabled(timeout=15000)
    await send.click()
    await expect(page.locator(".fb h3")).to_have_text("Check the body", timeout=10000)
    await page.get_by_role("button", name="Show solution").click()
    await page.get_by_role("button", name="Put it in the editor").click()
    await send.click()
    await expect(page.locator(".fb-ok")).to_contain_text("Task solved", timeout=10000)
    await page.goto(BASE + "/practice", wait_until="load")
    # The walkthrough's first step has no question, so the solved task is the only card.
    await expect(page.get_by_role("heading", name="Due today: 1 card")).to_be_visible(timeout=10000)
    await page.get_by_role("button", name="Start review").click()
    card = page.locator(".px-task")
    await expect(card.locator(".eyebrow").first).to_have_text("Task · Ask the shop, not its database")
    await expect(card.locator("details.px-shop summary")).to_have_text("Shop API")
    # The starter asks for the wrong product: the lesson's body diff shows, and nothing is marked.
    await card.get_by_role("button", name="Send", exact=True).click()
    await expect(card.locator(".fb h3")).to_have_text("Check the body")
    await expect(card.locator(".fb-diff")).to_contain_text('"id": 5,')
    await expect(card.locator(".px-verdict")).to_have_count(0)
    await type_sql(page, "GET /v1/products/5")
    await page.keyboard.press("Control+Enter")
    await expect(card.locator(".px-verdict")).to_contain_text("Solved.")
    await expect(card.locator(".px-task-reply")).to_contain_text("200")
    link = page.get_by_role("link", name="Go to the lesson task")
    await expect(link).to_have_attribute("href", "/apis/what-is-an-api?task=product-five")
    await link.click()
    # The lesson reads ?task=, then drops it; without it, it would open on task 2, the first unsolved one.
    await expect(page).to_have_url(re.compile(r"/apis/what-is-an-api$"))
    await expect(page.locator(".sql-now .eyebrow")).to_have_text("Task 1 of 4", timeout=10000)
    return "API task cards: a task solved in the lesson is the one card due; a wrong send gets the body diff unmarked; a right one is Solved with its 200; its link opens the lesson at task 1"


async def api_task_cards_phone(page):
    """An API task card on a phone: the open Shop API list fits the card, its text wraps rather than hiding past the
    edge, it doesn't push Send a screen away, and the page never scrolls sideways."""
    await page.set_viewport_size({"width": 390, "height": 844})
    await page.goto(BASE + "/apis/what-is-an-api", wait_until="load")
    send = page.get_by_role("button", name="Send", exact=True)
    await expect(send).to_be_enabled(timeout=15000)
    await send.click()
    await page.get_by_role("button", name="Show solution").click()
    await page.get_by_role("button", name="Put it in the editor").click()
    await send.click()
    await expect(page.locator(".fb-ok")).to_contain_text("Task solved", timeout=10000)
    await page.goto(BASE + "/practice", wait_until="load")
    await page.get_by_role("button", name="Start review").click()
    card = page.locator(".px-task")
    await card.locator("details.px-shop summary").click()
    await card.get_by_role("button", name="Send", exact=True).click()
    await expect(card.locator(".fb-diff")).to_be_visible()
    fit = await page.evaluate(
        """() => {
            const ref = document.querySelector('.px-shop .api-ref');
            const shop = document.querySelector('details.px-shop');
            return { page: document.documentElement.scrollWidth, hidden: ref.scrollWidth - ref.clientWidth, tall: shop.getBoundingClientRect().height, screen: innerHeight };
        }"""
    )
    assert fit["page"] == 390, fit
    assert fit["hidden"] <= 1, f"the endpoint table hides {fit['hidden']} px past the card's edge: {fit}"
    assert fit["tall"] <= fit["screen"] * 0.7, f"the open Shop API list is {fit['tall']} px tall on an {fit['screen']} px screen: {fit}"
    return f"API task card on a phone: page {fit['page']} px wide, the endpoint table hides {fit['hidden']} px, the open list is {round(fit['tall'])} px tall"


async def api_module1(page):
    """HTTP basics through the real worker: a QUERY request, a PATCH task, a 304 with no body, a JSON fix."""
    methods: list[str] = []
    page.on("request", lambda r: methods.append(r.method) if "/sandbox/api/" in r.url else None)

    async def ready(path):
        await page.goto(BASE + path, wait_until="load")
        await page.wait_for_function("navigator.serviceWorker.controller !== null", timeout=10000)
        await expect(page.get_by_role("button", name="Send", exact=True)).to_be_enabled(timeout=15000)

    async def solve(first_title):
        send = page.get_by_role("button", name="Send", exact=True)
        await send.click()
        await expect(page.locator(".fb h3")).to_have_text(first_title, timeout=10000)
        await page.get_by_role("button", name="Show solution").click()
        await page.get_by_role("button", name="Put it in the editor").click()
        await send.click()
        await expect(page.locator(".fb-ok")).to_contain_text("Task solved", timeout=10000)

    await ready("/apis/http-methods?step=query-searches")
    walk = page.locator(".walk")
    await expect(walk.locator(".walk-count")).to_have_text("Step 8 of 9")
    await expect(walk.locator(".app-card")).to_have_count(3, timeout=15000)
    assert "QUERY" in methods, methods
    await solve("Check the method")
    assert "PATCH" in methods, methods

    await ready("/apis/headers?step=not-modified")
    await walk.get_by_role("button", name="304", exact=True).click()
    reply = walk.locator("[data-panel='response']")
    await expect(reply.locator(".api-status").last).to_have_text("304 Not Modified", timeout=15000)
    await expect(reply.get_by_text("No body.")).to_be_visible()

    await ready("/apis/json")
    await solve("Check the status")
    return f"APIs lessons 2–6: QUERY and PATCH go out through the worker ({', '.join(sorted(set(methods)))}); a 304 comes back with no body; the JSON fix solves its task"


async def api_module2(page):
    """Designing REST APIs through the real worker: a cursor holds its place, v1's deprecation headers, a v2 task, and each lesson's own shop."""
    async def ready(path):
        await page.goto(BASE + path, wait_until="load")
        await page.wait_for_function("navigator.serviceWorker.controller !== null", timeout=10000)
        await expect(page.get_by_role("button", name="Send", exact=True)).to_be_enabled(timeout=15000)

    walk = page.locator(".walk")
    reply = walk.locator("[data-panel='response']")
    send = page.get_by_role("button", name="Send", exact=True)

    await ready("/apis/pagination?step=cursor-holds")
    await expect(walk.locator(".walk-count")).to_have_text("Step 6 of 8")
    await expect(walk.locator(".app-list li").first).to_contain_text("Yash Trivedi", timeout=15000)
    await expect(reply).to_contain_text('"id": 15')

    await ready("/apis/versioning")
    await expect(reply.locator(".api-status")).to_have_text("200 OK", timeout=15000)
    await expect(reply).to_contain_text("Wed, 30 Jun 2027 23:59:59 GMT")
    async with page.expect_response(lambda r: r.url.endswith("/sandbox/api/v1/products/3")):
        await send.click()
    await expect(page.locator(".fb h3")).to_have_text("Check the path", timeout=10000)
    await page.get_by_role("button", name="Show solution").click()
    await page.get_by_role("button", name="Put it in the editor").click()
    async with page.expect_response(lambda r: r.url.endswith("/sandbox/api/v2/products/3")) as v2:
        await send.click()
    assert (await (await v2.value).json())["price"] == {"amount": 129900, "currency": "INR"}
    await expect(page.locator(".fb-ok")).to_contain_text("Task solved", timeout=10000)

    # Lesson 12's shop has no versioning, though lesson 11's did a moment ago in this tab.
    await ready("/apis/openapi")
    await expect(reply).to_contain_text('"3.2.1"', timeout=15000)
    await type_sql(page, "GET /v2/products/3")
    async with page.expect_response(lambda r: r.url.endswith("/sandbox/api/v2/products/3")) as gone:
        await send.click()
    assert (await gone.value).status == 404
    await expect(page.locator(".fb")).to_contain_text("There's no /v2/products/3 on the shop API.", timeout=10000)
    return "APIs lessons 7–12: a cursor keeps its place after a sign-up; v1 replies carry Sunset; the v2 task solves with prices in paise; lesson 12's shop answers 404 for /v2"


async def api_module3(page):
    """Security through the real worker: an API key goes out in a real request, the sign-in step is recorded, and a CORS preflight is answered in the page."""
    async def ready(path):
        await page.goto(BASE + path, wait_until="load")
        await page.wait_for_function("navigator.serviceWorker.controller !== null", timeout=10000)
        await expect(page.get_by_role("button", name="Send", exact=True)).to_be_enabled(timeout=15000)

    walk = page.locator(".walk")
    send = page.get_by_role("button", name="Send", exact=True)

    await ready("/apis/api-keys")
    async with page.expect_response(lambda r: r.url.endswith("/sandbox/api/v1/products/5")) as first:
        await send.click()
    assert (await first.value).status == 401
    await page.get_by_role("button", name="Show solution").click()
    await page.get_by_role("button", name="Put it in the editor").click()
    async with page.expect_request(lambda r: r.url.endswith("/sandbox/api/v1/products/5")) as sent:
        await send.click()
    assert (await sent.value).headers.get("x-api-key") == "tx_live_9f2c4e7a1b"
    await expect(page.locator(".fb-ok")).to_contain_text("Task solved", timeout=10000)

    await ready("/apis/oauth-jwt?step=sign-in")
    await expect(walk.locator(".walk-count")).to_have_text("Step 2 of 9")
    await expect(walk.locator("[data-panel='response'] .api-status")).to_have_text("302 Found", timeout=15000)
    await expect(walk.locator("[data-panel='request']")).to_contain_text("Recorded: this part happens between the browser and the sign-in server")

    fetched = []
    page.on("request", lambda r: fetched.append(r.url) if "/sandbox/api/" in r.url else None)
    await ready("/apis/cors?step=preflight")
    await expect(walk.locator("[data-panel='response'] .api-status")).to_have_text("204 No Content", timeout=15000)
    await expect(walk.locator("[data-panel='response']")).to_contain_text("GET, HEAD, PUT, PATCH, DELETE")
    await expect(walk.locator("[data-panel='request']")).to_contain_text("answered inside the page")
    assert not any("/v1/customers/3" in u for u in fetched), fetched

    return "APIs lessons 13–15: the key goes out in a real request and solves the task; the sign-in step shows a recorded 302; the CORS preflight is answered in the page with its allowed methods"


async def api_module4(page):
    """Reliability through the real worker: a ### wait lets the window pass, and an Idempotency-Key goes out on a real payment and solves the task."""
    async def ready(path):
        await page.goto(BASE + path, wait_until="load")
        await page.wait_for_function("navigator.serviceWorker.controller !== null", timeout=10000)
        await expect(page.get_by_role("button", name="Send", exact=True)).to_be_enabled(timeout=15000)

    walk = page.locator(".walk")
    send = page.get_by_role("button", name="Send", exact=True)

    await ready("/apis/rate-limiting?step=wait")
    reply = walk.locator("[data-panel='response']")
    await expect(reply.locator(".api-exchange-label")).to_have_text("Reply 6: 200 OK", timeout=15000)
    await expect(walk.locator("[data-panel='request'] .api-exchange-label")).to_have_text("Request 6: GET /v1/products/5, after a 10 s wait")
    await expect(reply).to_contain_text('"burst";a=4;w=10')

    await ready("/apis/idempotency")
    async with page.expect_response(lambda r: r.url.endswith("/sandbox/api/v1/payments")):
        await send.click()
    await expect(page.locator(".fb h3")).to_be_visible(timeout=10000)
    await page.get_by_role("button", name="Show solution").click()
    await page.get_by_role("button", name="Put it in the editor").click()
    keys = []
    page.on("request", lambda r: keys.append(r.headers.get("idempotency-key")) if r.url.endswith("/sandbox/api/v1/payments") else None)
    await send.click()
    await expect(page.locator(".fb-ok")).to_contain_text("Task solved", timeout=10000)
    assert keys == ['"pay-28-c41d"', '"pay-28-c41d"'], keys
    return "APIs lessons 16–17: the waited request lands in a new window (a=4); the payment's Idempotency-Key goes out in real requests and solves the task"


async def linux_subject(page):
    await page.goto(BASE + "/linux", wait_until="load")
    await expect(page.get_by_text("20 lessons in 6 modules · 20 open now")).to_be_visible()
    await expect(page.get_by_role("link", name="One tree, starting at /").first).to_have_attribute("href", "/linux/file-system")
    await page.goto(BASE + "/", wait_until="load")
    await expect(page.locator("article.s-linux").get_by_role("link", name="20 of 20 open")).to_be_visible()
    return "Linux lists 20 lessons in 6 modules, all 20 open; its Home card links in"


async def linux_walkthrough(page):
    """Lesson 1's walkthrough runs its commands in the page: the terminal shows ls /, a prediction covers it, a refusal is explained."""
    walk = page.locator(".walk")
    term = walk.locator("[data-panel='terminal']")
    await page.goto(BASE + "/linux/file-system?step=the-root", wait_until="load")
    await expect(term).to_contain_text("dev@shop-server:~$ ls /", timeout=15000)
    await expect(term).to_contain_text("bin   dev  home  media")
    await page.goto(BASE + "/linux/file-system?step=logs", wait_until="load")
    await expect(term).to_contain_text("Answer the question above", timeout=15000)
    await page.get_by_role("button", name="2", exact=True).click()
    await expect(term).to_contain_text("access.log  error.log")
    await page.goto(BASE + "/linux/file-system?step=roots-home", wait_until="load")
    await expect(term).to_contain_text("listing it needs root, and you are dev.", timeout=15000)
    return "Linux lesson 1's walkthrough: ls / in GNU's columns, a covered prediction, and an explained Permission denied"


async def linux_tasks(page):
    """Typing in the task terminal: each command is checked; a task solves, another starts fresh, and Reset empties it."""
    await page.goto(BASE + "/linux/file-system", wait_until="load")
    box = page.get_by_role("textbox", name="Command")
    await expect(box).to_have_value("cd /tmp", timeout=15000)
    await box.press("Enter")
    await expect(page.locator(".fb")).to_contain_text("The output isn't the one the task wants.")
    await box.fill("pwd")
    await box.press("Enter")
    await expect(page.locator(".fb-ok")).to_contain_text("Task solved", timeout=10000)
    await expect(page.locator(".sql-work .term-log")).to_contain_text("dev@shop-server:/tmp$ pwd")
    await page.locator(".sql-tasks").get_by_role("button", name=re.compile("shop's logs")).click()
    await expect(page.locator(".sql-work .term-log")).to_have_text("")
    await box.fill("cd /var/log/shop")
    await box.press("Enter")
    await expect(page.locator(".fb-ok")).to_contain_text("Task solved", timeout=10000)
    await page.get_by_role("button", name="Start this task over").click()
    await expect(page.locator(".sql-work .term-log")).to_have_text("")
    await expect(page.locator(".sql-work .term-input")).to_contain_text("dev@shop-server:~$")
    return "Linux lesson 1's tasks: a command checked as it runs solves a task; each task has its own terminal; Reset starts over"


async def linux_module1(page):
    """Getting around, lessons 2-5: a case-sensitive cd, new and gone marks in the file view, and less paging in both terminals."""
    walk = page.locator(".walk")
    term = walk.locator("[data-panel='terminal']")
    files = walk.locator("[data-panel='files']")
    await page.goto(BASE + "/linux/ls-cd-pwd?step=case", wait_until="load")
    await expect(term).to_contain_text("bash: cd: Shop: No such file or directory", timeout=15000)
    await page.goto(BASE + "/linux/mkdir-touch?step=whole-path", wait_until="load")
    await expect(term).to_contain_text("/home/dev/shop/archive/2026/11:", timeout=15000)
    await expect(files.locator("tr.fv-new")).to_have_count(3)
    await page.goto(BASE + "/linux/cp-mv-rm?step=no-undo", wait_until="load")
    await expect(files.locator("tr.fv-gone")).to_contain_text("orders.csv", timeout=15000)
    await page.goto(BASE + "/linux/reading-files?step=page", wait_until="load")
    await expect(term.locator(".term-pager")).to_contain_text("01/Nov/2026:09:00:04", timeout=15000)
    await expect(term.locator(".term-pager .t-status")).to_have_text("/var/log/shop/access.log")
    fits = "e => e.scrollHeight <= e.clientHeight + 1"
    assert await term.locator(".term").evaluate(fits), "the walkthrough's less screen scrolls inside its box"
    await page.goto(BASE + "/linux/reading-files", wait_until="load")
    box = page.get_by_role("textbox", name="Command")
    await expect(box).to_have_value("head ~/shop/data/customers.csv", timeout=15000)
    work = page.locator(".sql-work")
    await box.fill("less /var/log/shop/access.log")
    await box.press("Enter")
    await expect(work.locator(".term-pager pre")).to_contain_text("01/Nov/2026:09:00:04")
    assert await work.locator(".term-pager pre").evaluate("e => getComputedStyle(e).backgroundColor") == "rgba(0, 0, 0, 0)", "the less screen has a page background"
    assert await work.locator(".term").evaluate(fits), "the task terminal's less screen scrolls inside its box"
    await box.press(" ")
    await expect(work.locator(".term-pager .t-status")).to_have_text(":")
    await work.get_by_role("button", name="Back").click()
    await expect(work.locator(".term-pager .t-status")).to_have_text("/var/log/shop/access.log")
    await box.press("q")
    await expect(work.locator(".term-pager")).to_have_count(0)
    await box.fill("head -n 5 ~/shop/data/customers.csv")
    await box.press("Enter")
    await expect(page.locator(".fb-ok")).to_contain_text("Task solved", timeout=10000)
    return "Linux lessons 2-5: cd Shop refused, mkdir -p marks three folders new, rm marks orders.csv gone, less pages in the walkthrough and the task terminal"


async def linux_module2(page):
    """Permissions and users, lessons 6-8: sudo reads the shadow file, chmod's mode is labelled part by part, chown's refusal is explained, and a root shell comes and goes."""
    walk = page.locator(".walk")
    term = walk.locator("[data-panel='terminal']")
    await page.goto(BASE + "/linux/users-groups?step=sudo", wait_until="load")
    await expect(term).to_contain_text("nobody:*:20346:0:99999:7:::", timeout=15000)
    await page.goto(BASE + "/linux/chmod?step=take-away", wait_until="load")
    files = walk.locator("[data-panel='files']")
    await expect(files.locator("tr.fv-changed")).to_contain_text("-rw-------", timeout=15000)
    bd = walk.locator("[data-panel='breakdown']")
    await bd.scroll_into_view_if_needed()
    for label in ["who", "operation", "permissions"]:
        await expect(bd).to_contain_text(label)
    await page.goto(BASE + "/linux/chown?step=not-yours", wait_until="load")
    await expect(term).to_contain_text("Only root may give a file to another user", timeout=15000)
    await page.goto(BASE + "/linux/users-groups", wait_until="load")
    box = page.get_by_role("textbox", name="Command")
    await expect(box).to_have_value("id", timeout=15000)
    work = page.locator(".sql-work")
    await box.fill("sudo -i")
    await box.press("Enter")
    await expect(work.locator(".term-input")).to_contain_text("root@shop-server:~#")
    await box.fill("exit")
    await box.press("Enter")
    await expect(work.locator(".term-input")).to_contain_text("dev@shop-server:~$")
    await page.goto(BASE + "/linux/chmod", wait_until="load")
    await expect(box).to_have_value("ls -l ~/shop/data/customers.csv", timeout=15000)
    await box.fill("chmod 640 ~/shop/data/customers.csv")
    await box.press("Enter")
    await expect(page.locator(".fb-ok")).to_contain_text("Task solved", timeout=10000)
    return "Linux lessons 6-8: sudo reads /etc/shadow, chmod go-r labelled who/operation/permissions, chown refused with its note, sudo -i and exit change the prompt, chmod 640 solves a task"


async def linux_module3(page):
    """Finding and combining, lessons 9-11: grep's matches light up, find refuses an unquoted pattern, a pipeline ranks visitors, and a task solves."""
    walk = page.locator(".walk")
    term = walk.locator("[data-panel='terminal']")
    await page.goto(BASE + "/linux/grep?step=match", wait_until="load")
    await expect(term.locator("mark.t-match")).to_have_count(3, timeout=15000)
    await expect(term.locator("mark.t-match").first).to_have_text("ERROR")
    weight = await term.locator("mark.t-match").first.evaluate("e => getComputedStyle(e).fontWeight")
    assert weight == "700", f"grep's matches are bold: {weight}"
    await page.goto(BASE + "/linux/find?step=unquoted", wait_until="load")
    await expect(term).to_contain_text("find: paths must precede expression: `orders.csv'", timeout=15000)
    await expect(term).to_contain_text("find: possible unquoted pattern after predicate `-name'?")
    await page.goto(BASE + "/linux/pipes?step=top-ips", wait_until="load")
    await expect(term).to_contain_text("13 192.0.2.15", timeout=15000)
    text = await term.locator(".term-log").inner_text()
    assert text.index("13 192.0.2.15") < text.index("12 198.51.100.61") < text.index("5 203.0.113.7"), text
    await page.goto(BASE + "/linux/pipes", wait_until="load")
    box = page.get_by_role("textbox", name="Command")
    await expect(box).to_have_value("grep cancelled ~/shop/data/orders.csv", timeout=15000)
    await box.fill("grep -c cancelled ~/shop/data/orders.csv")
    await box.press("Enter")
    await expect(page.locator(".fb-ok")).to_contain_text("Task solved", timeout=10000)
    return "Linux lessons 9-11: three bold ERROR matches, find's two lines for an unquoted *.csv, visitors ranked 13/12/…/5, grep -c solves the cancelled-orders task"


async def linux_module4(page):
    """Processes, lessons 12-15: top ranks export.py first, kill is refused on another user's process, systemd restarts a killed API, the fixed backup lands, and a STOP solves a task."""
    walk = page.locator(".walk")
    term = walk.locator("[data-panel='terminal']")
    await page.goto(BASE + "/linux/processes?step=top", wait_until="load")
    await expect(term).to_contain_text("PID USER      PR  NI", timeout=15000)
    text = await term.locator(".term-log").inner_text()
    assert text.index("1488 dev") < text.index("812 www-data") < text.index("1 root"), text
    await page.goto(BASE + "/linux/signals?step=not-yours", wait_until="load")
    await expect(term).to_contain_text("bash: kill: (812) - Operation not permitted", timeout=15000)
    await expect(term).to_contain_text("812 is node, run by www-data")
    await page.goto(BASE + "/linux/systemd?step=crash", wait_until="load")
    await expect(term).to_contain_text("Answer the question above", timeout=15000)
    await page.get_by_role("button", name="active (running), with a new main PID").click()
    await expect(term).to_contain_text("Main PID: 2041 (node)")
    await expect(term).to_contain_text("Active: active (running) since Sun 2026-11-01 10:00:02 UTC; 1s ago")
    await page.goto(BASE + "/linux/cron?step=fix", wait_until="load")
    await expect(term).to_contain_text("shop-2026-11-02.sql.gz", timeout=15000)
    await page.goto(BASE + "/linux/signals", wait_until="load")
    box = page.get_by_role("textbox", name="Command")
    await expect(box).to_have_value("pgrep -a python3", timeout=15000)
    await box.fill("kill -STOP 1488")
    await box.press("Enter")
    await expect(page.locator(".fb-ok")).to_contain_text("Task solved", timeout=10000)
    return "Linux lessons 12-15: top ranks python3 (1488) over node and systemd, kill 812 is refused with a note, the killed API is back as 2041, the fixed backup is listed, kill -STOP 1488 solves a task"


async def linux_module5(page):
    """Shell environment, lessons 16-18: export reaches a child, a heredoc waits at >, apt asks then installs, an environment task solves, Ctrl+C leaves the > prompt."""
    walk = page.locator(".walk")
    term = walk.locator("[data-panel='terminal']")
    await page.goto(BASE + "/linux/environment?step=export", wait_until="load")
    await expect(term).to_contain_text("[hello]", timeout=15000)
    await page.goto(BASE + "/linux/bash-scripting?step=heredoc", wait_until="load")
    await expect(term).to_contain_text("Hello, dev", timeout=15000)
    text = await term.locator(".term-log").inner_text()
    assert "> #!/bin/bash" in text and "> EOF" in text, text
    await page.goto(BASE + "/linux/packages?step=install", wait_until="load")
    await expect(term).to_contain_text("Answer the question above", timeout=15000)
    await page.get_by_role("button", name="3: jq and two libraries").click()
    await expect(term).to_contain_text("Do you want to continue? [Y/n]")
    await expect(term).to_contain_text("Setting up jq (1.7.1-3ubuntu0.24.04.4) ...")
    await page.goto(BASE + "/linux/environment", wait_until="load")
    box = page.get_by_role("textbox", name="Command")
    await expect(box).to_have_value("printenv HOME", timeout=15000)
    await page.locator(".sql-tasks").get_by_role("button", name=re.compile("SHOP_ENV")).click()
    await expect(box).to_have_value("SHOP_ENV=production", timeout=10000)
    await box.press("Enter")
    await expect(page.locator(".fb")).to_contain_text("set but not exported", timeout=10000)
    await box.fill("export SHOP_ENV=production")
    await box.press("Enter")
    await expect(page.locator(".fb-ok")).to_contain_text("Task solved", timeout=10000)
    work = page.locator(".sql-work")
    await box.fill("cat > ~/x.sh <<'EOF'")
    await box.press("Enter")
    await expect(work.locator(".term-input")).to_contain_text("> ")
    await box.press("Control+c")
    await expect(work.locator(".term-log")).to_contain_text("> ^C")
    await expect(work.locator(".term-input")).to_contain_text("dev@shop-server:~$")
    return "Linux lessons 16-18: export reaches bash -c, the heredoc waits at > and runs, apt asks and installs jq, export solves the SHOP_ENV task, Ctrl+C leaves the > prompt"


async def linux_module6(page):
    """Remote and network, lessons 19-20: the ssh step ends on the server, a task terminal logs in and out, scp solves a task, curl -i shows the reply's headers."""
    walk = page.locator(".walk")
    term = walk.locator("[data-panel='terminal']")
    await page.goto(BASE + "/linux/ssh?step=login", wait_until="load")
    await expect(term).to_contain_text("Welcome to Ubuntu 24.04.1 LTS", timeout=15000)
    await expect(term).to_contain_text("dev@shop-server:~$ hostname")
    await page.goto(BASE + "/linux/ssh", wait_until="load")
    box = page.get_by_role("textbox", name="Command")
    work = page.locator(".sql-work")
    await expect(box).to_have_value("wc -l ~/shop/data/customers.csv", timeout=15000)
    await box.fill("ssh shop-server")
    await box.press("Enter")
    await expect(work.locator(".term-input")).to_contain_text("dev@shop-server:~$", timeout=10000)
    await expect(page.locator(".shell-files")).to_contain_text("shop/")
    await box.fill("exit")
    await box.press("Enter")
    await expect(work.locator(".term-log")).to_contain_text("Connection to shop-server closed.")
    await expect(work.locator(".term-input")).to_contain_text("dev@laptop:~$")
    await page.locator(".sql-tasks").get_by_role("button", name=re.compile("products.csv")).click()
    await box.fill("scp shop-server:~/shop/data/products.csv ~/Downloads/")
    await box.press("Enter")
    await expect(page.locator(".fb-ok")).to_contain_text("Task solved", timeout=10000)
    await page.goto(BASE + "/linux/network-tools?step=curl-i", wait_until="load")
    await expect(term).to_contain_text("HTTP/1.1 200 OK", timeout=15000)
    await expect(term).to_contain_text("Server: nginx/1.24.0 (Ubuntu)")
    return "Linux lessons 19-20: ssh's step ends on shop-server, a task terminal logs in and out with the files following, scp solves the download task, curl -i shows nginx's headers"


async def api_module5(page):
    """Beyond REST through the real worker: a nested GraphQL query, a Connect call and a recorded gRPC call, and webhook retries after a wait."""
    async def ready(path):
        await page.goto(BASE + path, wait_until="load")
        await page.wait_for_function("navigator.serviceWorker.controller !== null", timeout=10000)
        await expect(page.get_by_role("button", name="Send", exact=True)).to_be_enabled(timeout=15000)

    walk = page.locator(".walk")
    reply = walk.locator("[data-panel='response']")
    send = page.get_by_role("button", name="Send", exact=True)

    async def solve(path, ending, starter_ending=None):
        await ready(path)
        async with page.expect_response(lambda r: r.url.endswith(starter_ending or ending)):
            await send.click()
        await expect(page.locator(".fb h3")).to_be_visible(timeout=10000)
        await page.get_by_role("button", name="Show solution").click()
        await page.get_by_role("button", name="Put it in the editor").click()
        async with page.expect_request(lambda r: r.url.endswith(ending) and r.method == "POST"):
            await send.click()
        await expect(page.locator(".fb-ok")).to_contain_text("Task solved", timeout=10000)

    await ready("/apis/graphql?step=nested")
    await expect(reply.locator(".api-status")).to_have_text("200 OK", timeout=15000)
    await expect(reply).to_contain_text("Skipping Rope")
    await expect(reply).to_contain_text("application/graphql-response+json")
    await solve("/apis/graphql", "/sandbox/api/graphql")

    await ready("/apis/grpc?step=connect-call")
    await expect(reply).to_contain_text("Power Bank", timeout=15000)
    await expect(walk.locator("[data-panel='request']")).to_contain_text("/sandbox/api/tintelix.shop.v1.ProductService/GetProduct")
    await ready("/apis/grpc?step=grpc-on-the-wire")
    await expect(reply).to_contain_text("grpc-status: 0", timeout=15000)
    await expect(walk.locator("[data-panel='request']")).to_contain_text("Recorded: the sandbox speaks Connect")
    await solve("/apis/grpc", "/sandbox/api/tintelix.shop.v1.ProductService/GetProduct", "/sandbox/api/v1/products/12")

    await ready("/apis/webhooks?step=retries")
    await page.get_by_role("button", name="4", exact=True).click()
    await expect(reply).to_contain_text("2026-11-01T12:35:05Z", timeout=15000)
    await solve("/apis/webhooks", "/sandbox/api/v1/webhooks")
    return "APIs lessons 18–20: the nested query and a Connect call go through the worker and solve their tasks; the gRPC call shows as recorded; the webhook's retries line up after an hour's wait"

DSA_READY = ".dsa-scene[data-ready='true']"


async def pref_saved(page, key):
    """Waits until the device store has written a preference, so a reload can't cut the write short."""
    await page.wait_for_function(
        """key => new Promise(done => {
            const r = indexedDB.open('tintelix');
            r.onsuccess = () => {
                const db = r.result;
                const g = db.transaction('prefs').objectStore('prefs').get(key);
                g.onsuccess = () => { db.close(); done(!!g.result); };
                g.onerror = () => { db.close(); done(false); };
            };
            r.onerror = () => done(false);
        })""",
        arg=key,
        timeout=5000,
    )


async def lesson_reached(page, lesson_id, step):
    """Waits until the device store has saved the lesson's furthest step, so the next page reads it."""
    await page.wait_for_function(
        """([id, step]) => new Promise(done => {
            const r = indexedDB.open('tintelix');
            r.onsuccess = () => {
                const db = r.result;
                const g = db.transaction('progress').objectStore('progress').get(id);
                g.onsuccess = () => { db.close(); done((g.result?.furthestStep ?? -1) >= step); };
                g.onerror = () => { db.close(); done(false); };
            };
            r.onerror = () => done(false);
        })""",
        arg=[lesson_id, step],
        timeout=5000,
    )


async def practice_flow(page):
    """Practice: a lesson's steps unlock its questions, a review session marks and links back, and a SQL prediction adds SQL to Mastery."""
    await page.goto(BASE + "/practice", wait_until="load")
    await expect(page.get_by_role("heading", name="No cards yet")).to_be_visible(timeout=10000)
    await page.goto(BASE + "/system-design/latency-percentiles", wait_until="load")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    for _ in range(5):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("What the tail taught us")
    await lesson_reached(page, "latency-percentiles", 5)
    await page.get_by_role("navigation", name="Sections").get_by_role("link", name="Practice").click()
    await expect(page).to_have_url(BASE + "/practice")
    await expect(page.get_by_role("heading", name="Due today: 3 cards")).to_be_visible(timeout=10000)
    await expect(page.get_by_text("3 new from lessons you've reached")).to_be_visible()
    await page.get_by_role("button", name="Start review").click()
    session = page.locator(".px-session")
    await expect(session.get_by_role("heading", name="Card 1 of 3")).to_be_visible()
    card = session.locator(".px-card")
    first = card.locator(".px-opts .btn").first
    if await first.count():
        await first.click()
    else:
        await card.get_by_role("textbox", name="Your answer").fill("10")
        await card.get_by_role("button", name="Check").click()
    await expect(card.locator(".px-verdict")).to_be_visible()
    link = session.get_by_role("link", name="Go to the lesson step")
    href = await link.get_attribute("href")
    assert href and href.startswith("/system-design/latency-percentiles?step="), f"step link was {href}"
    await session.get_by_role("button", name="End session").click()
    await expect(page.get_by_role("heading", name=re.compile(r"^You got [01] of 1 right\.$"))).to_be_visible()
    await expect(page.get_by_text("2 cards weren't answered: they stay due.")).to_be_visible()
    await page.get_by_role("link", name="Back to Practice").click()
    # The answered card isn't due again today, so two stay due.
    await expect(page.get_by_role("heading", name="Due today: 2 cards")).to_be_visible(timeout=10000)
    await page.goto(BASE + "/", wait_until="load")
    home = page.locator(".px-duecard")
    await expect(home).to_contain_text("2 cards to review", timeout=10000)
    await home.get_by_role("link", name="Review now").click()
    await expect(page).to_have_url(BASE + "/practice")
    await page.goto(BASE + "/sql/app-and-database", wait_until="load")
    walk = page.locator(".walk")
    await expect(walk.locator("[data-panel='database']")).to_contain_text("Wireless Earbuds", timeout=30000)
    await walk.get_by_role("button", name="Step 5: An order points at its customer").click()
    await walk.get_by_role("button", name="1", exact=True).click()
    await expect(walk.locator(".walk-verdict")).to_contain_text("Right.")
    await page.wait_for_timeout(500)
    await page.goto(BASE + "/practice", wait_until="load")
    mastery = page.locator(".px-mastery")
    await expect(mastery.locator("summary")).to_have_count(2, timeout=10000)
    await expect(mastery.locator("summary", has_text="SQL")).to_contain_text("100%")
    await expect(page.get_by_role("heading", name="Due today: 2 cards")).to_be_visible()
    await page.set_viewport_size({"width": 390, "height": 844})
    await expect(page.get_by_role("button", name="Start review")).to_be_visible()
    # The card's link opens its step, then drops ?step= so a reload resumes where the learner was.
    titles = {"watch-the-tail": "Watch p99, not the average", "fan-out": "Ten calls, and one is slow", "hedge": "Ask twice, keep the first answer"}
    await page.set_viewport_size({"width": 1440, "height": 900})
    await page.goto(BASE + href, wait_until="load")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    await expect(page.locator(".narr h2")).to_have_text(titles[href.split("?step=")[1]])
    await expect(page).to_have_url(BASE + "/system-design/latency-percentiles")
    return "Practice: empty at first; the latency lesson's 6 steps unlock 3 cards; a session marks an answer and its ?step= link opens that step; ending it leaves 2 due on Practice and Home; a SQL prediction puts SQL at 100% under Mastery"


async def practice_phone_options(page):
    """On a phone, long answer options wrap inside their buttons instead of spilling out of them."""
    await page.set_viewport_size({"width": 390, "height": 844})
    await page.goto(BASE + "/system-design/vertical-horizontal-scaling", wait_until="load")
    await page.wait_for_selector(STAGE_READY, timeout=10000)
    for _ in range(4):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("What scaling taught us")
    await lesson_reached(page, "vertical-horizontal-scaling", 4)
    await page.goto(BASE + "/practice", wait_until="load")
    await page.get_by_role("button", name="Start review").click()
    checked = 0
    for _ in range(3):
        opts = page.locator(".px-session .px-opts .btn")
        if await opts.count():
            spill = await opts.evaluate_all("bs => bs.filter(b => b.scrollHeight > b.clientHeight + 1).map(b => b.textContent)")
            assert not spill, f"options spill out of their buttons: {spill}"
            checked += await opts.count()
            await opts.first.click()
        else:
            await page.get_by_role("textbox").fill("64")
            await page.get_by_role("button", name="Check").click()
        next_btn = page.get_by_role("button", name=re.compile("^(Next|Finish)$"))
        await next_btn.click()
    assert checked >= 6, f"only {checked} option buttons checked"
    return f"Practice on a phone: {checked} answer options wrap inside their buttons"


async def dsa_subject(page):
    await page.goto(BASE + "/dsa", wait_until="load")
    await expect(page.get_by_text("24 lessons in 8 modules · 24 open now")).to_be_visible()
    await expect(page.locator("main a[href='/dsa/how-to-solve']").first).to_be_visible()
    return "DSA subject page lists 24 lessons in 8 modules with the written ones open"


async def dsa_intro_flow(page):
    await page.goto(BASE + "/dsa/how-to-solve", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Solve it before you code it")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    await expect(page.locator(".dsa-scene .ts-cell b")).to_have_text(["3", "8", "1", "9", "4", "6"])
    await expect(page.locator(".dsa-code li.lit code")).to_contain_text("function twoSum")
    await page.locator("body").click(position={"x": 5, "y": 5})
    for _ in range(3):
        await page.keyboard.press("ArrowRight")
    await expect(page.locator(".narr h2")).to_have_text("Step 4: start with the brute force")
    # Playback pauses on the fifth pair and locks Next until the learner predicts.
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=12000)
    await expect(page.locator(".dsa-note")).to_have_text("3 + 6 = 9, not 10")
    await expect(page.locator(".nav-btns .btn.primary")).to_be_disabled()
    await page.locator(".dsa-predict").get_by_role("button", name="6 + 8").click()
    await expect(page.locator(".dsa-predict .verdict")).to_have_text("Not quite: it's 8 + 1. Watch it play.")
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Pairs checked: 10", timeout=12000)
    await expect(page.locator(".dsa-note")).to_have_text("Positions 2 and 3 add up to 10")
    await expect(page.locator(".narr-body")).to_contain_text("checking 10 pairs")
    # The same site lights in Python.
    await expect(page.locator(".dsa-code li.lit code")).to_have_text("        return [i, j];")
    await page.get_by_role("button", name="Python").click()
    await expect(page.locator(".dsa-code li.lit code")).to_have_text("                return [i, j]")
    # A bad custom input is refused in plain words; a good one plays to the pair.
    form = page.locator(".dsa-form")
    await form.locator("input[name='nums']").fill("1, x")
    await form.get_by_role("button", name="Run it").click()
    await expect(form.locator("small")).to_have_text("“x” isn't a whole number.")
    await form.locator("input[name='nums']").fill("4, 6")
    await form.locator("input[name='target']").fill("10")
    await form.get_by_role("button", name="Run it").click()
    await expect(page.locator(".dsa-source")).to_contain_text("Playing your input")
    await expect(page.locator(".dsa-note")).to_have_text("Positions 0 and 1 add up to 10", timeout=8000)
    await page.locator(".dsa-input").get_by_role("button", name="Empty list").click()
    await expect(page.locator(".dsa-note")).to_have_text("Every pair checked: no two numbers add up to 5", timeout=8000)
    await page.get_by_role("button", name="Back to the example").click()
    await expect(page.locator(".dsa-source")).to_have_count(0)
    # A reload resumes on the same step, keeps Python and doesn't ask again.
    await pref_saved(page, "dsa.lang")
    await pref_saved(page, "dsa.predict.dsa-how-to-solve")
    await page.reload(wait_until="load")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    await expect(page.locator(".narr h2")).to_have_text("Step 4: start with the brute force")
    await expect(page.locator(".seg button.on")).to_have_text("Python")
    await expect(page.locator(".dsa-predict.ask")).to_have_count(0)
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Pairs checked: 10", timeout=12000)
    return "DSA lesson 1: prediction locks then plays; 10 pairs; Python lights the same line; custom input checked and played; reload resumes"


async def dsa_practice_flow(page):
    await page.goto(BASE + "/dsa/how-to-solve", wait_until="load")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    await page.locator(".track .st").nth(7).click()
    await expect(page.locator(".narr h2")).to_have_text("Your turn: Two Sum on LeetCode")
    link = page.locator(".dsa-practice a")
    await expect(link).to_have_text("Two Sum")
    await expect(link).to_have_attribute("href", "https://leetcode.com/problems/two-sum/")
    await page.locator(".dsa-practice input").check()
    await pref_saved(page, "dsa.leetcode")
    await page.reload(wait_until="load")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    await expect(page.locator(".dsa-practice input")).to_be_checked()
    await page.locator(".track .st").nth(4).click()
    await expect(page.locator(".narr-body")).to_contain_text("it checks all 120 pairs")
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Pairs checked: 120", timeout=15000)
    await page.goto(BASE + "/dsa/how-to-solve/cheatsheet", wait_until="load")
    await expect(page.get_by_role("heading", name="Time and space")).to_be_visible()
    await expect(page.get_by_text("Every pair: O(n²) time, O(1) extra space")).to_be_visible()
    await expect(page.locator(".sheet-code div").first).to_have_text("export function twoSum(nums: number[], target: number): number[] | null {")
    return "DSA lesson 1: LeetCode tick survives a reload; worst case counts 120 pairs; cheatsheet shows time, space and code"


async def dsa_questions_flow(page):
    """DSA questions unlock as the lesson is read: none on step 1, the lesson's first one once step 2 is open, and its
    review link opens the lesson at that step, even when the lesson would resume elsewhere."""
    await page.goto(BASE + "/dsa/how-to-solve", wait_until="load")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    await lesson_reached(page, "dsa-how-to-solve", 0)
    await page.goto(BASE + "/practice", wait_until="load")
    # This lesson's first question is on step 2, the clarifying questions.
    await expect(page.get_by_role("heading", name="No cards yet")).to_be_visible(timeout=10000)
    await page.goto(BASE + "/dsa/how-to-solve#clarify", wait_until="load")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    await expect(page.locator(".narr h2")).to_have_text("Step 2: ask the questions that change the tool")
    await lesson_reached(page, "dsa-how-to-solve", 1)
    # Back on step 1, so the lesson would resume there: only the review link's #clarify can open step 2.
    await page.locator(".track .st").nth(0).click()
    await expect(page.locator(".narr h2")).to_have_text("Step 1: say it back in your own words")
    await page.wait_for_function(
        """id => new Promise(done => {
            const r = indexedDB.open('tintelix');
            r.onsuccess = () => {
                const g = r.result.transaction('progress').objectStore('progress').get(id);
                g.onsuccess = () => { r.result.close(); done(g.result?.lastStep === 0); };
                g.onerror = () => { r.result.close(); done(false); };
            };
            r.onerror = () => done(false);
        })""",
        arg="dsa-how-to-solve",
        timeout=5000,
    )
    await page.goto(BASE + "/practice", wait_until="load")
    await expect(page.get_by_role("heading", name="Due today: 1 card")).to_be_visible(timeout=10000)
    await page.get_by_role("button", name="Start review").click()
    session = page.locator(".px-session")
    card = session.locator(".px-card")
    await expect(card).to_contain_text("DSA")
    await expect(card).to_contain_text("decides how fast the solution must be")
    await card.locator(".px-opts .btn").first.click()
    await expect(card.locator(".px-verdict")).to_be_visible()
    link = session.get_by_role("link", name="Go to the lesson step")
    await expect(link).to_have_attribute("href", "/dsa/how-to-solve#clarify")
    await link.click()
    # The page reads #clarify, then drops it so a reload resumes from the saved step.
    await expect(page).to_have_url(re.compile(r"/dsa/how-to-solve(#clarify)?$"))
    await page.wait_for_selector(DSA_READY, timeout=10000)
    await expect(page.locator(".narr h2")).to_have_text("Step 2: ask the questions that change the tool")
    return "DSA questions: none on step 1; step 2 offers its one question, whose review link opens the lesson at step 2"


async def dsa_arrays_flow(page):
    await page.goto(BASE + "/dsa/arrays-big-o", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Why inserting at the front is slow")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Steps: 1", timeout=8000)
    await expect(page.locator(".narr-body")).to_contain_text("That takes 1 step")
    await page.locator(".track .st").nth(1).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await page.locator(".dsa-predict").get_by_role("button", name="6", exact=True).click()
    await expect(page.locator(".dsa-predict .verdict")).to_have_text("Right: 6.")
    await expect(page.locator(".dsa-scene .ts-array[data-id='nums'] .ts-cell b")).to_have_text(["0", "4", "1", "3", "2", "5", "6", "2", "1"], timeout=12000)
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Steps: 9")
    await page.locator(".track .st").nth(5).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["42", "19"])
    await expect(page.locator(".dsa-scene .ts-array[data-id='sums'] .ts-cell b")).to_have_text(["23", "22", "27", "28", "30", "30", "29"], timeout=20000)
    await page.locator(".track .st").nth(6).click()
    await expect(page.locator(".dsa-scene .ts-grid tbody tr")).to_have_count(3)
    await page.locator(".track .st").nth(7).click()
    await expect(page.locator(".dsa-card dd").first).to_have_text("Many range sums over an array that doesn't change")
    await page.locator(".track .st").nth(9).click()
    await expect(page.locator(".dsa-practice a")).to_have_count(4)
    await page.goto(BASE + "/dsa/arrays-big-o/cheatsheet", wait_until="load")
    await expect(page.get_by_role("heading", name="When to reach for it")).to_be_visible()
    await expect(page.locator(".sheet-code div.chg")).to_have_count(2)
    return "DSA lesson 2: one-step read; insert prediction right and 9 steps; 42 vs 19 compared; grid of 3 rows; card; 4 problems; cheatsheet marks 2 changed lines"

async def dsa_strings_flow(page):
    await page.goto(BASE + "/dsa/strings", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Is it a palindrome?")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    await expect(page.locator(".dsa-scene .ts-array[data-id='s'] .ts-cell b")).to_have_text(list("racecar"))
    await page.locator(".track .st").nth(2).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await page.locator(".dsa-predict").get_by_role("button", name="i to 1, j to 5", exact=True).click()
    await expect(page.locator(".dsa-predict .verdict")).to_have_text("Right: i to 1, j to 5.")
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Steps: 3", timeout=10000)
    await page.locator(".track .st").nth(3).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["48", "12"])
    await page.locator(".track .st").nth(6).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=15000)
    await page.locator(".dsa-predict").get_by_role("button", name="0", exact=True).click()
    await expect(page.locator(".dsa-predict .verdict")).to_have_text("Right: 0.")
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Steps: 18", timeout=15000)
    await expect(page.locator(".dsa-scene .ts-map[data-id='counts'] tbody td:nth-child(2)")).to_have_text(["0"] * 6)
    # Custom input: capitals are refused with a plain message; "noon" runs two compares.
    await page.locator(".track .st").nth(5).click()
    await page.locator(".dsa-form input[name='s']").fill("Noon")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator("#err-s")).to_have_text("Use the letters a to z only: “N” isn't one.")
    await page.locator(".dsa-form input[name='s']").fill("noon")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Steps: 2", timeout=10000)
    await page.locator(".track .st").nth(8).click()
    await expect(page.locator(".dsa-card dd").first).to_have_text("A string checked against itself backwards, or two strings with the same letters in any order")
    await page.locator(".track .st").nth(9).click()
    await expect(page.locator(".dsa-practice a")).to_have_count(4)
    await page.goto(BASE + "/dsa/strings/cheatsheet", wait_until="load")
    await expect(page.locator(".sheet-code div.chg")).to_have_count(1)
    return "DSA lesson 3: racecar in cells; i/j prediction right and 3 compares; 48 vs 12; counts prediction and every count back to 0; capitals refused, noon runs; card; 4 problems; cheatsheet"

async def dsa_hashing_flow(page):
    await page.goto(BASE + "/dsa/hashing", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Find the pair in one pass")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    buckets = page.locator(".dsa-scene .ts-map[data-id='buckets'] tbody tr")
    await page.locator(".track .st").nth(2).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await page.locator(".dsa-predict").get_by_role("button", name="Bucket 1, with 8", exact=True).click()
    await expect(page.locator(".dsa-predict .verdict")).to_have_text("Right: Bucket 1, with 8.")
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Steps: 7", timeout=10000)
    await expect(buckets.nth(1).locator("td").nth(1)).to_have_text("8, 1")
    await expect(buckets.nth(3)).to_have_class("m-bad")
    await page.locator(".track .st").nth(3).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await page.locator(".dsa-predict").get_by_role("button", name="Yes: 1, at position 2", exact=True).click()
    await expect(page.locator(".dsa-predict .verdict")).to_have_text("Right: Yes: 1, at position 2.")
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Steps: 4", timeout=10000)
    await page.locator(".track .st").nth(4).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["120", "16"])
    await page.locator(".track .st").nth(5).click()
    sums = page.locator(".dsa-scene .ts-map[data-id='sums'] tbody tr td:first-child")
    await expect(sums).to_have_text(["0", "1", "3", "4", "6", "7"], timeout=15000)
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Steps: 5")
    await page.locator(".track .st").nth(6).click()
    await expect(buckets.nth(0).locator("td").nth(1)).to_have_text("7, 14, 21, 28, 35, 42", timeout=15000)
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Steps: 12", timeout=15000)
    await page.locator(".track .st").nth(7).click()
    await expect(page.locator(".dsa-card dd").first).to_have_text("The slow way keeps searching for something it has already walked past: a value, a partner, a running sum")
    await page.locator(".track .st").nth(8).click()
    await expect(page.locator(".dsa-practice a")).to_have_count(4)
    await page.goto(BASE + "/dsa/hashing/cheatsheet", wait_until="load")
    await expect(page.locator(".sheet-code div.chg")).to_have_count(1)
    return "DSA lesson 4: bucket prediction right, 1 lands with 8, 10 not in bucket 3; one-pass prediction right in 4 steps; 120 vs 16; running sums 0,1,3,4,6,7; every key in bucket 0; card; 4 problems; cheatsheet"

async def dsa_two_pointers_flow(page):
    await page.goto(BASE + "/dsa/two-pointers", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Close in from both ends")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    await page.locator(".track .st").nth(2).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await page.locator(".dsa-predict").get_by_role("button", name="hi, left to 8", exact=True).click()
    await expect(page.locator(".dsa-predict .verdict")).to_have_text("Right: hi, left to 8.")
    await expect(page.locator(".dsa-scene .ts-array[data-id='nums'] .ts-cell.m-found b")).to_have_text(["4", "6"], timeout=15000)
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Steps: 5")
    await page.locator(".track .st").nth(4).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["120", "15"])
    await page.locator(".track .st").nth(5).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await page.locator(".dsa-predict").get_by_role("button", name="Skipped: it matches the last number kept", exact=True).click()
    await expect(page.locator(".dsa-scene .ts-array[data-id='nums'] .ts-cell.m-done b")).to_have_text(["1", "2", "3", "5"], timeout=15000)
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Steps: 7")
    # Unsorted numbers: the pointers meet and miss 1 + 9.
    await page.locator(".track .st").nth(6).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "none", timeout=15000)
    await expect(page.locator(".dsa-scene .ts-array[data-id='nums'] .ts-cell.m-found")).to_have_count(0)
    # A custom unsorted list warns at the start.
    await page.locator(".dsa-form input[name='nums']").fill("5, 1, 4")
    await page.locator(".dsa-form input[name='target']").fill("5")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "none", timeout=10000)
    await page.get_by_role("button", name="Replay").click()
    await expect(page.locator(".dsa-note")).to_have_text("These numbers aren't sorted, so the inward rule can miss a pair")
    await page.locator(".track .st").nth(7).click()
    await expect(page.locator(".dsa-card dd").first).to_have_text("A sorted array and a question about pairs, or rearranging items in place")
    await page.locator(".track .st").nth(8).click()
    await expect(page.locator(".dsa-practice a")).to_have_count(5)
    await page.goto(BASE + "/dsa/two-pointers/cheatsheet", wait_until="load")
    await expect(page.locator(".sheet-code div.chg")).to_have_count(2)
    return "DSA lesson 5: hi-moves prediction right, 4 + 6 in 5 checks; 120 vs 15; skip prediction right, 1 2 3 5 kept in 7 steps; unsorted pointers meet and miss; card; 5 problems; cheatsheet"

async def dsa_window_flow(page):
    await page.goto(BASE + "/dsa/sliding-window", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("The longest run with no repeats")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    await page.locator(".track .st").nth(1).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await page.locator(".dsa-predict").get_by_role("button", name="1", exact=True).click()
    await expect(page.locator(".dsa-predict .verdict")).to_have_text("Right: 1.")
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=15000)
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Steps: 9")
    await page.locator(".track .st").nth(4).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await page.locator(".dsa-predict").get_by_role("button", name="left drops the first a, then a joins", exact=True).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=20000)
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Steps: 15")
    await expect(page.locator(".dsa-scene .ts-vars dd")).to_have_text("3")
    await page.locator(".track .st").nth(5).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["136", "16"])
    # Custom letters: pwwkew's longest run is wke.
    await page.locator(".dsa-form input[name='s']").fill("pwwkew")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=15000)
    await expect(page.locator(".dsa-scene .ts-vars dd")).to_have_text("3")
    await page.locator(".track .st").nth(6).click()
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Steps: 9", timeout=15000)
    await page.locator(".track .st").nth(8).click()
    await expect(page.locator(".dsa-card dd").first).to_have_text("The best run of neighbouring items in an array or string: longest, shortest, or a fixed size")
    await page.locator(".track .st").nth(9).click()
    await expect(page.locator(".dsa-practice a")).to_have_count(5)
    await page.goto(BASE + "/dsa/sliding-window/cheatsheet", wait_until="load")
    await expect(page.locator(".sheet-code div.chg")).to_have_count(1)
    return "DSA lesson 6: slide prediction right in 9 steps; shrink prediction right, abc found in 15 steps; 136 vs 16; pwwkew gives 3; bbbbb in 9; card; 5 problems; cheatsheet"

async def dsa_binary_flow(page):
    await page.goto(BASE + "/dsa/binary-search", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Twenty guesses for a million")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    cells = page.locator(".dsa-scene .ts-array[data-id='nums'] .ts-cell")
    await page.locator(".track .st").nth(2).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await page.locator(".dsa-predict").get_by_role("button", name="Right of 16: lo moves to position 5", exact=True).click()
    await expect(page.locator(".dsa-predict .verdict")).to_have_text("Right: Right of 16: lo moves to position 5.")
    await expect(page.locator(".dsa-scene .ts-cell.m-found b")).to_have_text("23", timeout=15000)
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Steps: 3")
    await expect(page.locator(".dsa-scene .ts-cell.m-dim")).to_have_count(8)
    await page.locator(".track .st").nth(3).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["16", "5"])
    # Plain halving on a turned list throws 18 away.
    await page.locator(".track .st").nth(4).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "none", timeout=15000)
    await expect(page.locator(".dsa-scene .ts-cell.m-found")).to_have_count(0)
    await page.locator(".track .st").nth(5).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    # The code is covered while the prediction is open, since it can give the answer away.
    await expect(page.locator(".dsa-code-cover")).to_contain_text("Answer first: the code can give it away.")
    await expect(page.locator(".dsa-code-body li.lit")).to_have_count(0)
    # Looking anyway shows it, with the lit line scrolled into view inside a long listing.
    await page.locator(".dsa-code-cover").get_by_role("button", name="Show the code").click()
    await expect(page.locator(".dsa-code-body li.lit").first).to_be_visible(timeout=5000)
    lit_in_view = """() => { const box = document.querySelector('.dsa-code-body').getBoundingClientRect(); const li = document.querySelector('.dsa-code-body li.lit').getBoundingClientRect(); return li.top >= box.top && li.bottom <= box.bottom; }"""
    assert await page.evaluate(lit_in_view), "the lit line is scrolled out of the code panel"
    await page.locator(".dsa-predict").get_by_role("button", name="No: keep the left half", exact=True).click()
    await expect(page.locator(".dsa-scene .ts-cell.m-found b")).to_have_text("18", timeout=15000)
    await page.locator(".track .st").nth(6).click()
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Steps: 20", timeout=25000)
    await expect(page.locator(".dsa-note")).to_have_text("1000 is the biggest whole number with a square no bigger than 1000000", timeout=5000)
    await page.locator(".dsa-form input[name='target']").fill("99")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator(".dsa-note")).to_have_text("9 is the biggest whole number with a square no bigger than 99", timeout=15000)
    await page.locator(".track .st").nth(7).click()
    await expect(page.locator(".dsa-card dd").first).to_have_text("Sorted data and a big n, or a yes/no question that flips once as the answer grows")
    await page.locator(".track .st").nth(8).click()
    await expect(page.locator(".dsa-practice a")).to_have_count(5)
    await page.goto(BASE + "/dsa/binary-search/cheatsheet", wait_until="load")
    await expect(page.locator(".sheet-code div.chg")).to_have_count(1)
    return "DSA lesson 7: halving prediction right, 23 in 3 probes with 8 cells ruled out; 16 vs 5; plain halving misses 18 on a turned list; the code stays covered until Show the code, then its lit line is in view; rotated search finds it; 20 guesses for a million; √99 is 9; card; 5 problems; cheatsheet"

async def dsa_recursion_flow(page):
    await page.goto(BASE + "/dsa/recursion", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("The function that calls itself")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    cards = page.locator(".dsa-scene .ts-calls li")
    await expect(cards).to_have_text(["factorial(5)"])
    await page.locator(".track .st").nth(1).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await expect(cards).to_have_count(5)
    await page.locator(".dsa-predict").get_by_role("button", name="2", exact=True).click()
    await expect(page.locator(".dsa-predict .verdict")).to_have_text("Right: 2.")
    await expect(cards).to_have_text(["factorial(5)= 120"], timeout=10000)
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Calls: 5")
    # No base case: the stack only grows.
    await page.locator(".track .st").nth(2).click()
    await expect(page.locator(".dsa-scene .ts-calls li.more")).to_have_text("4 more calls below", timeout=15000)
    await expect(cards.first).to_have_text("factorial(-6)")
    await page.locator(".track .st").nth(3).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=15000)
    await page.locator(".dsa-predict").get_by_role("button", name="Yes: this is repeated work", exact=True).click()
    await expect(page.locator(".dsa-predict .verdict")).to_have_text("Right: Yes: this is repeated work.")
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Calls: 15", timeout=25000)
    await expect(page.locator(".dsa-scene .ts-tree g.ts-node")).to_have_count(15)
    await page.locator(".track .st").nth(4).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=20000)
    await expect(page.locator(".dsa-scene .ts-tree g.ts-node")).to_have_count(9)
    await expect(page.locator(".dsa-scene .ts-tree g.m-found")).to_have_count(2)
    await expect(page.locator(".dsa-scene .ts-map[data-id='memo'] td:first-child")).to_have_text(["2", "3", "4", "5"])
    await page.locator(".dsa-form input[name='n']").fill("6")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=20000)
    await expect(page.locator(".dsa-scene .ts-tree g.ts-node")).to_have_count(11)
    await page.locator(".track .st").nth(5).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["25", "11"])
    await page.locator(".track .st").nth(6).click()
    await expect(page.locator(".dsa-card dd").first).to_have_text("A problem holds a smaller copy of itself: n depends on n − 1, a tree on its subtrees")
    await page.locator(".track .st").nth(7).click()
    await expect(page.locator(".dsa-practice a")).to_have_count(4)
    await page.goto(BASE + "/dsa/recursion/cheatsheet", wait_until="load")
    await expect(page.locator(".sheet-code div.chg")).to_have_count(2)
    return "DSA lesson 8: stack prediction right, 5 cards unwind to 120; no base case piles up past 0; repeat prediction right, 15-call tree; memo tree of 9 with 2 memo answers; n = 6 gives 11; 25 vs 11; card; 4 problems; cheatsheet"

async def dsa_backtracking_flow(page):
    await page.goto(BASE + "/dsa/backtracking", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Try, fail, undo, try again")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    await page.locator(".track .st").nth(1).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await page.locator(".dsa-predict").get_by_role("button", name="Undo 3, then try skipping it", exact=True).click()
    await expect(page.locator(".dsa-predict .verdict")).to_have_text("Right: Undo 3, then try skipping it.")
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=25000)
    await expect(page.locator(".dsa-scene .ts-tree g.ts-node")).to_have_count(15)
    await expect(page.locator(".dsa-scene .ts-tree g.m-found .ts-sub")).to_have_text(["1 2 3", "1 2", "1 3", "1", "2 3", "2", "3", "∅"])
    await page.locator(".track .st").nth(4).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=15000)
    await page.locator(".dsa-predict").get_by_role("button", name="Take the queen off row 1 and move it on", exact=True).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "solved", timeout=25000)
    await expect(page.locator(".dsa-scene .ts-grid td.m-found")).to_have_count(4)
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Steps: 26")
    await page.locator(".dsa-form input[name='n']").fill("5")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "solved", timeout=20000)
    await expect(page.locator(".dsa-scene .ts-grid td.m-found")).to_have_count(5)
    await page.locator(".track .st").nth(5).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["359", "15"])
    await page.locator(".track .st").nth(6).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "none", timeout=25000)
    await page.locator(".track .st").nth(7).click()
    await expect(page.locator(".dsa-card dd").first).to_have_text("Every arrangement that follows the rules, or one that does: subsets, orders, placements")
    await page.locator(".track .st").nth(8).click()
    await expect(page.locator(".dsa-practice a")).to_have_count(5)
    await page.goto(BASE + "/dsa/backtracking/cheatsheet", wait_until="load")
    await expect(page.locator(".sheet-code div.chg")).to_have_count(1)
    return "DSA lesson 9: undo prediction right, 8 leaves in take-first order; dead-end prediction right, 4 queens in 26 tries; 5 queens custom; 359 vs 15; 3 queens can't fit; card; 5 problems; cheatsheet"

async def dsa_lists_flow(page):
    await page.goto(BASE + "/dsa/linked-lists", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Turn the chain around")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    await expect(page.locator(".dsa-scene .ts-list path.ts-link:not(.back)")).to_have_count(4)
    await page.locator(".track .st").nth(2).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await page.locator(".dsa-predict").get_by_role("button", name="To 2, the node it saved", exact=True).click()
    await expect(page.locator(".dsa-predict .verdict")).to_have_text("Right: To 2, the node it saved.")
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=20000)
    await expect(page.locator(".dsa-scene .ts-list path.ts-link.back")).to_have_count(4)
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Steps: 5")
    await page.locator(".track .st").nth(4).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "again", timeout=15000)
    await expect(page.locator(".dsa-scene .ts-map[data-id='seen'] td:first-child")).to_have_text(["#0", "#1", "#2", "#3"])
    await page.locator(".track .st").nth(5).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await page.locator(".dsa-predict").get_by_role("button", name="They land on the same node", exact=True).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "meet", timeout=10000)
    await expect(page.locator(".dsa-scene .ts-list g.m-found text.v")).to_have_text("-4")
    await page.locator(".dsa-form input[name='nums']").fill("1, 2, 3")
    await page.locator(".dsa-form input[name='pos']").fill("-1")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "end", timeout=10000)
    await page.locator(".track .st").nth(6).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["9", "8"])
    await page.locator(".track .st").nth(8).click()
    await expect(page.locator(".dsa-card dd").first).to_have_text("A linked list whose links must change, or a question about a loop, the middle, or the end")
    await page.locator(".track .st").nth(9).click()
    await expect(page.locator(".dsa-practice a")).to_have_count(5)
    await page.goto(BASE + "/dsa/linked-lists/cheatsheet", wait_until="load")
    await expect(page.locator(".sheet-code div.chg")).to_have_count(1)
    return "DSA lesson 10: 4 forward arrows turn into 4 back arrows after the curr prediction; a remembered node repeats; fast meets slow at -4 after the prediction; no loop in 1, 2, 3; 9 vs 8; card; 5 problems; cheatsheet"

async def dsa_stacks_flow(page):
    await page.goto(BASE + "/dsa/stacks-queues", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Do the brackets match?")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    await page.locator(".track .st").nth(2).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await expect(page.locator(".dsa-scene .ts-stack li")).to_have_text(["(", "[", "{"])
    await page.locator(".dsa-predict").get_by_role("button", name="The ( on top", exact=True).click()
    await expect(page.locator(".dsa-predict .verdict")).to_have_text("Right: The ( on top.")
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=15000)
    await expect(page.locator(".dsa-scene .ts-stack .ts-empty")).to_be_visible()
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Steps: 8")
    await page.locator(".dsa-form input[name='s']").fill("(a)")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator("#err-s")).to_have_text("Use only the brackets ( ) [ ] { }: “a” isn't one.")
    await page.locator(".track .st").nth(3).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "mismatch", timeout=10000)
    await expect(page.locator(".dsa-scene .ts-stack li.m-bad")).to_have_text("[")
    await page.locator(".track .st").nth(4).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=15000)
    await expect(page.locator(".dsa-scene .ts-array[data-id='counts'] .ts-cell b")).to_have_text(["1", "2", "3", "3"])
    await expect(page.locator(".dsa-scene .ts-queue li b")).to_have_text(["100", "3001", "3002"])
    await page.locator(".track .st").nth(7).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=15000)
    await page.locator(".dsa-predict").get_by_role("button", name="69, on top", exact=True).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=20000)
    await expect(page.locator(".dsa-scene .ts-array[data-id='wait'] .ts-cell b")).to_have_text(["1", "1", "4", "2", "1", "1", "0", "0"])
    await page.locator(".dsa-form input[name='temps']").fill("30, 60, 90")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=15000)
    await expect(page.locator(".dsa-scene .ts-array[data-id='wait'] .ts-cell b")).to_have_text(["1", "1", "0"])
    await page.locator(".track .st").nth(8).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["28", "15"])
    await page.locator(".track .st").nth(9).click()
    await expect(page.locator(".dsa-card dd").first).to_have_text("Matching pairs, the most recent unfinished item, or the next bigger value to the right")
    await page.locator(".track .st").nth(10).click()
    await expect(page.locator(".dsa-practice a")).to_have_count(5)
    await page.goto(BASE + "/dsa/stacks-queues/cheatsheet", wait_until="load")
    await expect(page.locator(".sheet-code div.chg")).to_have_count(1)
    return "DSA lesson 11: top-of-stack prediction right, empty stack after 8; letters refused; ([)] caught at [; recent counts 1 2 3 3; 69-first prediction right, waits 1 1 4 2 1 1 0 0; custom temps; 28 vs 15; card; 5 problems; cheatsheet"

async def dsa_trees_flow(page):
    await page.goto(BASE + "/dsa/binary-trees", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Four ways to walk a tree")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    await expect(page.locator(".dsa-scene .ts-tree g.ts-node")).to_have_count(7)
    order = page.locator(".dsa-scene .ts-array[data-id='order'] .ts-cell b")
    await page.locator(".track .st").nth(1).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await page.locator(".dsa-predict").get_by_role("button", name="1, the left child of 2", exact=True).click()
    await expect(page.locator(".dsa-predict .verdict")).to_have_text("Right: 1, the left child of 2.")
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=20000)
    await expect(order).to_have_text(["4", "2", "1", "3", "6", "5", "7"])
    await page.locator(".track .st").nth(2).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=20000)
    await expect(order).to_have_text(["1", "2", "3", "4", "5", "6", "7"])
    await page.locator(".track .st").nth(3).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=20000)
    await expect(order).to_have_text(["1", "3", "2", "5", "7", "6", "4"])
    await page.locator(".track .st").nth(5).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await page.locator(".dsa-predict").get_by_role("button", name="2, at the front", exact=True).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=15000)
    await expect(order).to_have_text(["4", "2", "6", "1", "3", "5", "7"])
    await page.locator(".dsa-form input[name='tree']").fill("1, null, null, 4")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator("#err-tree")).to_have_text("4 has no node above it to hang from.")
    await page.locator(".dsa-form input[name='tree']").fill("1, 2, 3, null, 4")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=15000)
    await expect(order).to_have_text(["1", "2", "3", "4"])
    await page.locator(".track .st").nth(6).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["27", "6"])
    await page.locator(".track .st").nth(8).click()
    await expect(page.locator(".dsa-card dd").first).to_have_text("A tree where every node must be visited: copy it, sum it, measure it, or read it level by level")
    await page.locator(".track .st").nth(9).click()
    await expect(page.locator(".dsa-practice a")).to_have_count(5)
    await page.goto(BASE + "/dsa/binary-trees/cheatsheet", wait_until="load")
    await expect(page.locator(".sheet-code div.chg")).to_have_count(1)
    return "DSA lesson 12: preorder prediction right, 4 2 1 3 6 5 7; inorder 1 to 7; postorder 1 3 2 5 7 6 4; queue prediction right, levels in order; a hanging 4 refused; custom tree; 27 vs 6; card; 5 problems; cheatsheet"

async def dsa_bst_flow(page):
    await page.goto(BASE + "/dsa/binary-search-trees", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Left is smaller, right is bigger")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    nodes = page.locator(".dsa-scene .ts-tree g.ts-node")
    await page.locator(".track .st").nth(2).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await page.locator(".dsa-predict").get_by_role("button", name="Only in 8's right subtree", exact=True).click()
    await expect(page.locator(".dsa-predict .verdict")).to_have_text("Right: Only in 8's right subtree.")
    await expect(page.locator(".dsa-scene .ts-tree g.m-found text").first).to_have_text("13", timeout=10000)
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Steps: 4")
    await page.locator(".track .st").nth(3).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["14", "4"])
    await page.locator(".track .st").nth(4).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=10000)
    await expect(nodes).to_have_count(8)
    await expect(page.locator(".dsa-scene .ts-tree g.m-found text").first).to_have_text("5")
    await page.locator(".dsa-form input[name='tree']").fill("")
    await page.locator(".dsa-form input[name='target']").fill("9")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=10000)
    await expect(nodes).to_have_count(1)
    await page.locator(".track .st").nth(5).click()
    await expect(page.locator(".dsa-note")).to_have_text("Every node passed against its children", timeout=10000)
    await page.locator(".track .st").nth(6).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await page.locator(".dsa-predict").get_by_role("button", name="Between 5 and 7", exact=True).click()
    await expect(page.locator(".dsa-note")).to_have_text("Not a binary search tree", timeout=10000)
    await expect(page.locator(".dsa-scene .ts-tree g.m-bad text").first).to_have_text("4")
    await page.locator(".track .st").nth(7).click()
    await expect(page.locator(".dsa-scene .ts-steps")).to_have_text("Steps: 7", timeout=15000)
    await page.locator(".track .st").nth(8).click()
    await expect(page.locator(".dsa-card dd").first).to_have_text("Sorted data that keeps changing, or any question about a binary search tree")
    await page.locator(".track .st").nth(9).click()
    await expect(page.locator(".dsa-practice a")).to_have_count(5)
    await page.goto(BASE + "/dsa/binary-search-trees/cheatsheet", wait_until="load")
    await expect(page.locator(".sheet-code div.chg")).to_have_count(1)
    return "DSA lesson 13: right-subtree prediction right, 13 in 4 steps; 14 vs 4; 5 inserted under 6; empty tree gets root 9; the children-only check passes the trap; range prediction right, 4 caught; chain takes 7; card; 5 problems; cheatsheet"

async def dsa_heaps_flow(page):
    await page.goto(BASE + "/dsa/heaps", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Always serve the smallest first")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    cells = page.locator(".dsa-scene .ts-heap .ts-hcells b")
    await page.locator(".track .st").nth(1).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await page.locator(".dsa-predict").get_by_role("button", name="It swaps up past 5", exact=True).click()
    await expect(page.locator(".dsa-predict .verdict")).to_have_text("Right: It swaps up past 5.")
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=20000)
    await expect(cells).to_have_text(["1", "3", "2", "5", "9", "8", "7"])
    await expect(page.locator(".dsa-scene .ts-heap svg line")).to_have_count(6)
    await page.locator(".track .st").nth(2).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=25000)
    await expect(page.locator(".dsa-scene .ts-array[data-id='popped'] .ts-cell b")).to_have_text(["1", "2", "3", "5", "7", "8", "9"])
    await page.locator(".track .st").nth(5).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=15000)
    await page.locator(".dsa-predict").get_by_role("button", name="9 replaces 3 and sinks", exact=True).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=15000)
    await expect(cells).to_have_text(["7", "9", "8"])
    await page.locator(".dsa-form input[name='nums']").fill("1, 2, 3, 4")
    await page.locator(".dsa-form input[name='k']").fill("2")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator(".dsa-note")).to_have_text("The top of the heap, 3, is the 2nd largest", timeout=15000)
    await page.locator(".track .st").nth(6).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["34", "10"])
    await page.locator(".track .st").nth(8).click()
    await expect(page.locator(".dsa-card dd").first).to_have_text("The smallest or largest again and again: top k, the next job, merging sorted lists, a running median")
    await page.locator(".track .st").nth(9).click()
    await expect(page.locator(".dsa-practice a")).to_have_count(5)
    await page.goto(BASE + "/dsa/heaps/cheatsheet", wait_until="load")
    await expect(page.locator(".sheet-code div.chg")).to_have_count(1)
    return "DSA lesson 14: bubble-up prediction right, heap 1 3 2 5 9 8 7 drawn as a tree; pops come out sorted; replace prediction right, heap of 3 ends 7 9 8; custom k 2; 34 vs 10; card; 5 problems; cheatsheet"

async def dsa_tries_flow(page):
    await page.goto(BASE + "/dsa/tries", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Autocomplete in a few steps")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    matches = page.locator(".dsa-scene .ts-map[data-id='matches'] td:nth-child(2)")
    await page.locator(".track .st").nth(1).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=15000)
    await expect(matches).to_have_text(["car", "card", "care", "cart"])
    await page.locator(".track .st").nth(2).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await page.locator(".dsa-predict").get_by_role("button", name="It follows the nodes already there", exact=True).click()
    await expect(page.locator(".dsa-predict .verdict")).to_have_text("Right: It follows the nodes already there.")
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=30000)
    await expect(page.locator(".dsa-scene .ts-tree g.ts-node")).to_have_count(12)
    await expect(page.locator(".dsa-scene .ts-tree g.ts-node.end")).to_have_count(7)
    await page.locator(".track .st").nth(3).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=15000)
    await expect(matches).to_have_text(["car", "card", "care", "cart"])
    await page.locator(".dsa-form input[name='words']").fill("car, car")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator("#err-words")).to_have_text("“car” appears twice.")
    await page.locator(".dsa-form input[name='words']").fill("tea, team, ten, to")
    await page.locator(".dsa-form input[name='prefix']").fill("te")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=15000)
    await expect(matches).to_have_text(["tea", "team", "ten"])
    await page.locator(".track .st").nth(4).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["44", "9"])
    await page.locator(".track .st").nth(5).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "missing", timeout=10000)
    await page.locator(".track .st").nth(7).click()
    await expect(page.locator(".dsa-card dd").first).to_have_text("Many words searched by how they begin: autocomplete, prefix counts, letter-by-letter checks")
    await page.locator(".track .st").nth(8).click()
    await expect(page.locator(".dsa-practice a")).to_have_count(4)
    await page.goto(BASE + "/dsa/tries/cheatsheet", wait_until="load")
    await expect(page.locator(".sheet-code div.chg")).to_have_count(1)
    return "DSA lesson 15: scan finds car card care cart; follow prediction right, 11 nodes and 7 word ends; trie walk finds the same 4; a repeated word refused; custom te gives tea team ten; 44 vs 9; cow stops at o; card; 4 problems; cheatsheet"

async def dsa_islands_flow(page):
    await page.goto(BASE + "/dsa/bfs-dfs", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Count the islands")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    note = page.locator(".dsa-note")
    await page.locator(".track .st").nth(2).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await page.locator(".dsa-predict").get_by_role("button", name="No: it's already part of island 1", exact=True).click()
    await expect(page.locator(".dsa-predict .verdict")).to_have_text("Right: No: it's already part of island 1.")
    await expect(note).to_have_text("3 islands", timeout=15000)
    await expect(page.locator(".dsa-scene .ts-grid td.m-done")).to_have_count(7)
    await page.locator(".track .st").nth(3).click()
    await expect(note).to_have_text("3 islands", timeout=20000)
    await page.locator(".track .st").nth(4).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await page.locator(".dsa-predict").get_by_role("button", name="4", exact=True).click()
    await expect(note).to_have_text("The bottom-right is 6 steps away", timeout=15000)
    await page.locator(".dsa-form input[name='grid']").fill("120")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator("#err-grid")).to_have_text("Use only 0 and 1: “2” isn't one.")
    await page.locator(".dsa-form input[name='grid']").fill("11 11")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(note).to_have_text("The bottom-right is 2 steps away", timeout=10000)
    await page.locator(".track .st").nth(5).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["360", "66"])
    await page.locator(".track .st").nth(6).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["30", "24"])
    await page.locator(".track .st").nth(7).click()
    await expect(page.locator(".dsa-card dd").first).to_have_text("A grid or a network: count the regions, flood an area, or find the fewest steps between two places")
    await page.locator(".track .st").nth(8).click()
    await expect(page.locator(".dsa-practice a")).to_have_count(5)
    await page.goto(BASE + "/dsa/bfs-dfs/cheatsheet", wait_until="load")
    await expect(page.locator(".sheet-code div.chg")).to_have_count(1)
    return "DSA lesson 16: scan prediction right, 3 islands with 7 cells claimed; depth first agrees; ring prediction right, maze exit 6 steps away; a 2 refused; custom 2 × 2; 360 vs 66; marking late 30 vs 24; card; 5 problems; cheatsheet"

async def dsa_topo_flow(page):
    await page.goto(BASE + "/dsa/topological-sort", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Which course comes first?")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    order = page.locator(".dsa-scene .ts-array[data-id='order'] .ts-cell b")
    await expect(page.locator(".dsa-scene .ts-graph g.ts-gnode")).to_have_count(6)
    await expect(page.locator(".dsa-scene .ts-graph line.ts-edge")).to_have_count(6)
    await page.locator(".track .st").nth(1).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=15000)
    await expect(order).to_have_text(["0", "1", "2", "3", "4", "5"])
    await page.locator(".track .st").nth(2).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await page.locator(".dsa-predict").get_by_role("button", name="Its count drops to 0 and it joins the queue", exact=True).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=20000)
    await expect(order).to_have_text(["0", "1", "2", "3", "5", "4"])
    await page.locator(".dsa-form input[name='courses']").fill("0>1, 1-2")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator("#err-courses")).to_have_text("“1-2” isn't an edge like 0>1.")
    await page.locator(".dsa-form input[name='courses']").fill("0>1, 1>0")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator(".dsa-note")).to_have_text("The queue is empty with 2 courses left: they wait on each other in a cycle", timeout=10000)
    await page.locator(".track .st").nth(3).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["232", "15"])
    await page.locator(".track .st").nth(4).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "cycle", timeout=10000)
    await expect(page.locator(".dsa-scene .ts-graph g.ts-gnode.m-bad")).to_have_count(4)
    await page.locator(".track .st").nth(5).click()
    await expect(page.locator(".dsa-card dd").first).to_have_text("Tasks with \"before\" rules: prerequisites, build steps, any order that must respect every arrow")
    await page.locator(".track .st").nth(6).click()
    await expect(page.locator(".dsa-practice a")).to_have_count(3)
    await page.goto(BASE + "/dsa/topological-sort/cheatsheet", wait_until="load")
    await expect(page.locator(".sheet-code div.chg")).to_have_count(1)
    return "DSA lesson 17: 6 courses drawn in layers; scanning orders them 0 to 5; queue prediction right, Kahn gives 0 1 2 3 5 4; a 1-2 edge refused; a 2-cycle caught; 232 vs 15; the cycle never clears; card; 3 problems; cheatsheet"


async def dsa_dijkstra_flow(page):
    await page.goto(BASE + "/dsa/dijkstra", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("The quickest way across town")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    badges = page.locator(".dsa-scene .ts-graph g.ts-badge text")
    await expect(page.locator(".dsa-scene .ts-graph g.ts-gnode")).to_have_count(6)
    await expect(page.locator(".dsa-scene .ts-graph text.ts-w")).to_have_count(8)
    await expect(badges).to_have_text(["0", "∞", "∞", "∞", "∞", "∞"])
    await page.locator(".track .st").nth(1).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=15000)
    await expect(badges).to_have_text(["0", "5", "2", "6", "8", "9"])
    await page.locator(".track .st").nth(2).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await expect(page.locator(".dsa-scene .ts-heap .ts-hcells small")).to_have_text(["to 1", "to 4", "to 1"])
    await page.locator(".dsa-predict").get_by_role("button", name="Place 1, at 5 minutes", exact=True).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=20000)
    await expect(badges).to_have_text(["0", "5", "2", "6", "8", "9"])
    await expect(page.locator(".dsa-scene .ts-heap .ts-empty")).to_have_text("empty")
    await page.locator(".dsa-form input[name='roads']").fill("0>1:2, 2>1:-10")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator("#err-roads")).to_have_text("Weights go from −9 to 99: 2>1:−10.")
    await page.locator(".dsa-form input[name='roads']").fill("0>1:3, 1>2:4, 3")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator(".dsa-note")).to_have_text("The heap is empty: every reachable place has settled", timeout=10000)
    await expect(badges).to_have_text(["0", "3", "7", "∞"])
    await page.locator(".track .st").nth(3).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["49", "15"])
    await page.locator(".track .st").nth(4).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=10000)
    await expect(page.locator(".dsa-scene .ts-graph text.ts-w")).to_have_text(["2", "5", "−4"])
    await expect(badges).to_have_text(["0", "2", "5"])
    await page.locator(".track .st").nth(5).click()
    await expect(page.locator(".dsa-card dd").first).to_have_text("Cheapest or quickest route from one start, where roads cost different amounts and none is negative")
    await page.locator(".track .st").nth(6).click()
    await expect(page.locator(".dsa-practice a")).to_have_count(3)
    await page.goto(BASE + "/dsa/dijkstra/cheatsheet", wait_until="load")
    await expect(page.locator(".sheet-code div.chg")).to_have_count(1)
    return "DSA lesson 18: 6 places with weights; every-road rounds give 0 5 2 6 8 9; heap offers labelled by place; nearest-first prediction right; −10 refused, −4 shown with a minus sign; an unreachable place stays ∞; 49 vs 15; a negative road leaves 1 at 2; card; 3 problems; cheatsheet"

async def dsa_union_flow(page):
    await page.goto(BASE + "/dsa/union-find", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Are these two connected?")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    trees = page.locator(".dsa-scene .ts-forest figure")
    cables = page.locator(".dsa-scene .ts-array[data-id='cables'] .ts-cell")
    await expect(trees).to_have_count(8)
    await expect(page.locator(".dsa-scene .ts-array[data-id='cables'] .ts-cell b")).to_have_text(["0-1", "2-3", "1-3", "4-5", "5-6", "3-0", "6-4"])
    await page.locator(".track .st").nth(1).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=15000)
    await expect(page.locator(".dsa-scene .ts-array[data-id='group'] .ts-cell b")).to_have_text(["0", "0", "0", "0", "4", "4", "4", "7"])
    await expect(page.locator(".dsa-note")).to_have_text("3 groups left, 2 cables closing a loop")
    await page.locator(".track .st").nth(2).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
    await expect(trees).to_have_count(3)
    # Long options wrap inside the prediction box rather than spilling past its edge.
    edge = await page.locator(".dsa-predict").bounding_box()
    for i in range(3):
        b = await page.locator(".dsa-predict .opts .btn").nth(i).bounding_box()
        assert b["x"] + b["width"] <= edge["x"] + edge["width"] - 8, f"option {i + 1} spills past the prediction box"
    await page.locator(".dsa-predict").get_by_role("button", name="The cable closes a loop: 3 and 0 already share a root", exact=True).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=20000)
    await expect(page.locator(".dsa-scene .ts-forest figcaption")).to_have_text(["size 4", "size 3", "size 1"])
    await expect(cables.nth(5)).to_have_class(re.compile(r"m-bad"))
    await expect(trees.first.locator("g.ts-node")).to_have_count(4)
    await expect(trees.first.locator("line")).to_have_count(3)
    await page.locator(".dsa-form input[name='cables']").fill("0>1")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator("#err-cables")).to_have_text("“0>1” isn't an edge like 0-1.")
    await page.locator(".dsa-form input[name='cables']").fill("0-1, 1-2, 2-0, 3")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator(".dsa-note")).to_have_text("2 groups left, 1 cable closing a loop", timeout=10000)
    await page.locator(".track .st").nth(3).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["99", "18"])
    await page.locator(".track .st").nth(4).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=15000)
    await expect(page.locator(".dsa-compare b")).to_have_text(["54", "18"])
    await expect(trees).to_have_count(1)
    await expect(trees.first.locator("line")).to_have_count(9)
    await page.locator(".track .st").nth(5).click()
    await expect(page.locator(".dsa-card dd").first).to_have_text("Connections arrive one by one and you ask whether two things are joined, count groups, or find the edge that makes a cycle")
    await page.locator(".track .st").nth(6).click()
    await expect(page.locator(".dsa-practice a")).to_have_count(2)
    await page.goto(BASE + "/dsa/union-find/cheatsheet", wait_until="load")
    await expect(page.locator(".sheet-code div.chg")).to_have_count(1)
    return "DSA lesson 19: 8 computers as 8 one-node trees; relabelling ends 0 0 0 0 4 4 4 7; loop prediction right; sizes 4, 3, 1; cable 3-0 marked a loop; a directed edge refused; a triangle gives 1 loop; 99 vs 18; without the tricks a 10-node chain, 54 vs 18; card; 2 problems; cheatsheet"

async def dsa_dp1d_flow(page):
    await page.goto(BASE + "/dsa/dp-1d", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Remember it, don't redo it")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    row = lambda r: page.locator(f".dsa-scene .ts-table[data-id='street'] tbody tr:nth-child({r}) td")
    note = page.locator(".dsa-note")
    await expect(row(1)).to_have_text(["2", "7", "9", "3", "1"])
    await page.locator(".track .st").nth(1).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=20000)
    await expect(page.locator(".dsa-scene .ts-tree[data-id='calls'] g.ts-node")).to_have_count(12)
    await expect(note).to_have_text("The most you can take is 12")
    await page.locator(".track .st").nth(2).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=15000)
    await page.locator(".dsa-predict").get_by_role("button", name="It's read from the memo, with no calls below it", exact=True).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=20000)
    await expect(page.locator(".dsa-scene .ts-tree[data-id='calls'] g.ts-node")).to_have_count(8)
    await expect(page.locator(".dsa-scene .ts-tree[data-id='calls'] g.ts-node.m-found")).to_have_count(3)
    await expect(row(2)).to_have_text(["2", "7", "11", "11", "12"])
    await page.locator(".track .st").nth(3).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=15000)
    await expect(row(2)).to_have_text(["2", "7", "11", "11", "12"])
    await expect(page.locator(".dsa-scene .ts-table[data-id='street'] td.m-found")).to_have_count(3)
    await expect(note).to_have_text("The most is 12: houses 0, 2, 4")
    await expect(page.locator(".dsa-form input[name='coins']")).to_have_count(0)
    await page.locator(".dsa-form input[name='houses']").fill("1, 2, x")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator("#err-houses")).to_have_text("“x” isn't a whole number.")
    await page.locator(".dsa-form input[name='houses']").fill("2, 1, 1, 2")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(note).to_have_text("The most is 4: houses 0, 3", timeout=10000)
    await page.locator(".track .st").nth(4).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=20000)
    fewest = page.locator(".dsa-scene .ts-table[data-id='fewest'] tbody td")
    await expect(fewest).to_have_count(12)
    await expect(fewest.last).to_have_text("3")
    await expect(note).to_have_text("11 takes 3 coins")
    await expect(page.locator(".dsa-form input[name='houses']")).to_have_count(0)
    await page.locator(".dsa-form input[name='coins']").fill("2")
    await page.locator(".dsa-form input[name='amount']").fill("3")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(note).to_have_text("3 can't be made: −1", timeout=10000)
    await page.locator(".track .st").nth(5).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["143", "10"])
    await page.locator(".track .st").nth(6).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=10000)
    await expect(note).to_have_text("The most is 10: houses 0, 3")
    await page.locator(".track .st").nth(7).click()
    await expect(page.locator(".dsa-card dd").first).to_have_text("A choice at every step, and the same smaller question keeps coming back: the most up to here, the fewest for this amount")
    await page.locator(".track .st").nth(8).click()
    await expect(page.locator(".dsa-practice a")).to_have_count(5)
    await page.goto(BASE + "/dsa/dp-1d/cheatsheet", wait_until="load")
    await expect(page.locator(".sheet-code div.chg")).to_have_count(1)
    return "DSA lesson 20: 5 houses; trying both makes 12 calls; memo prediction right, 8 calls with 3 read back; the row fills 2 7 11 11 12 and takes houses 0, 2, 4; a bad number refused; 2 1 1 2 gives 4; 11 from 1, 2, 5 is 3 coins; 3 from 2 is −1; 143 vs 10; the circle takes both ends; card; 5 problems; cheatsheet"

async def dsa_dp_tables_flow(page):
    await page.goto(BASE + "/dsa/dp-tables", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Fill the grid, read the answer")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    note = page.locator(".dsa-note")
    paths = lambda r: page.locator(f".dsa-scene .ts-table[data-id='paths'] tbody tr:nth-child({r}) td")
    await expect(page.locator(".dsa-scene .ts-table[data-id='paths'] tbody td")).to_have_count(12)
    await expect(page.locator(".dsa-scene .ts-table[data-id='paths'] td.m-bad")).to_have_text(["#"])
    await page.locator(".track .st").nth(1).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=20000)
    await expect(note).to_have_text("4 ways across")
    await expect(page.locator(".dsa-scene .ts-table[data-id='asked'] tbody tr:nth-child(1) td").first).to_have_text("4×")
    await page.locator(".track .st").nth(2).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=15000)
    await expect(paths(1)).to_have_text(["1", "1", "1", "1"])
    await expect(paths(2)).to_have_text(["1", "#", "1", "2"])
    await expect(paths(3)).to_have_text(["1", "1", "2", "4"])
    await expect(page.locator(".dsa-scene .ts-table[data-id='paths'] td.m-found")).to_have_text(["4"])
    await page.locator(".dsa-form input[name='grid']").fill("..., .x.")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator("#err-grid")).to_have_text("Use only . and #: “x” isn't one.")
    await page.locator(".dsa-form input[name='grid']").fill(".., ..")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(note).to_have_text("2 ways across", timeout=10000)
    await page.locator(".track .st").nth(3).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=15000)
    await expect(page.locator(".dsa-scene .ts-table[data-id='edits'] thead th")).to_have_text(["", "", "r", "o", "s"])
    await page.locator(".dsa-predict").get_by_role("button", name="1: the letters match, so copy the diagonal", exact=True).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=20000)
    await expect(note).to_have_text("horse → ros: 3 edits")
    await expect(page.locator(".dsa-scene .ts-table[data-id='edits'] tbody td").last).to_have_text("3")
    await page.locator(".dsa-form input[name='a']").fill("abc")
    await page.locator(".dsa-form input[name='b']").fill("abd")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(note).to_have_text("abc → abd: 1 edit", timeout=10000)
    await page.locator(".track .st").nth(4).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["251", "25"])
    await page.locator(".track .st").nth(5).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=15000)
    await expect(note).to_have_text("0 ways across")
    await page.locator(".track .st").nth(6).click()
    await expect(page.locator(".dsa-card dd").first).to_have_text("A grid, or two strings compared letter by letter, where a cell's answer comes from the cells above, left and diagonal")
    await page.locator(".track .st").nth(7).click()
    await expect(page.locator(".dsa-practice a")).to_have_count(4)
    await page.goto(BASE + "/dsa/dp-tables/cheatsheet", wait_until="load")
    await expect(page.locator(".sheet-code div.chg")).to_have_count(1)
    return "DSA lesson 21: a 3 × 4 grid with a rock; asking recursively finds 4 ways, the start asked 4 times; the grid fills 1 1 1 1 / 1 # 1 2 / 1 1 2 4; an x refused; a 2 × 2 grid gives 2; match prediction right, horse → ros is 3; abc → abd is 1; 251 vs 25; the maze gives 0; card; 4 problems; cheatsheet"

async def dsa_greedy_flow(page):
    await page.goto(BASE + "/dsa/greedy-intervals", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("When the obvious choice is right")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    note = page.locator(".dsa-note")
    bars = lambda i: page.locator(f".dsa-scene .ts-intervals[data-id='{i}'] g.ts-bar text")
    await expect(bars("bookings")).to_have_text(["2–6", "1–3", "8–10", "9", "15–18"])
    await page.locator(".track .st").nth(1).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=15000)
    await expect(note).to_have_text("No pair overlaps any more: 1–6, 8–10, 15–18")
    await page.locator(".track .st").nth(2).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=15000)
    await expect(bars("merged")).to_have_text(["1–6", "8–10"])
    await page.locator(".dsa-predict").get_by_role("button", name="It stays 8–10: the later end wins", exact=True).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=20000)
    await expect(bars("merged")).to_have_text(["1–6", "8–10", "15–18"])
    await expect(note).to_have_text("Merged: 1–6, 8–10, 15–18")
    await page.locator(".dsa-form input[name='bookings']").fill("6-2")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(page.locator("#err-bookings")).to_have_text("An interval can't end before it starts: 6-2.")
    await page.locator(".dsa-form input[name='bookings']").fill("1-4, 4-5")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(note).to_have_text("Merged: 1–5", timeout=10000)
    await page.locator(".track .st").nth(3).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=15000)
    await expect(note).to_have_text("3 coins: 5 + 5 + 1")
    await expect(page.locator(".dsa-scene .ts-array[data-id='taken'] .ts-cell b")).to_have_text(["5", "5", "1"])
    await page.locator(".track .st").nth(4).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["67", "20"])
    await page.locator(".track .st").nth(5).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=15000)
    await expect(note).to_have_text("3 coins: 4 + 1 + 1")
    await page.locator(".track .st").nth(6).click()
    await expect(page.locator(".dsa-card dd").first).to_have_text("Intervals, schedules, reaching as far as possible: a choice that looks obviously best at each step")
    await page.locator(".track .st").nth(7).click()
    await expect(page.locator(".dsa-practice a")).to_have_count(5)
    await page.goto(BASE + "/dsa/greedy-intervals/cheatsheet", wait_until="load")
    await expect(page.locator(".sheet-code div.chg")).to_have_count(1)
    return "DSA lesson 22: 5 bookings as bars; every pair merges to 1–6, 8–10, 15–18; inside-the-block prediction right; the sweep gives the same; 6-2 refused; 1-4 and 4-5 touch and merge; 11 is 5 + 5 + 1; 67 vs 20; 6 from 1, 3, 4 takes 3 coins greedily; card; 5 problems; cheatsheet"

async def dsa_guides_flow(page):
    await page.goto(BASE + "/dsa", wait_until="load")
    await expect(page.locator(".guides a")).to_have_count(3)
    await page.locator(".guides a", has_text="Which pattern?").click()
    await expect(page).to_have_url(BASE + "/dsa/which-pattern")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Which pattern?")
    q = page.locator(".which-q h2")
    yes = page.locator(".which-q").get_by_role("button", name="Yes", exact=True)
    no = page.locator(".which-q").get_by_role("button", name="No", exact=True)
    await expect(q).to_have_text("Can each state be a node and each move an edge?")
    await yes.click()
    await no.click()
    await no.click()
    await expect(q).to_have_text("Do edges arrive one at a time, while you keep asking whether two nodes are joined yet?")
    await yes.click()
    await expect(page.locator(".which-a h2")).to_have_text("Union-find")
    await expect(page.locator(".which-trail li")).to_have_count(4)
    await page.get_by_role("button", name="Change your answer to: Do the moves cost different amounts?").click()
    await expect(q).to_have_text("Do the moves cost different amounts?")
    await expect(page.locator(".which-trail li")).to_have_count(1)
    await yes.click()
    await no.click()
    await expect(page.locator(".which-a h2")).to_have_text("Dijkstra's shortest path")
    await page.locator(".which-a a").click()
    # The lesson opens that step, then drops the #step from the address so a reload resumes as usual.
    await expect(page).to_have_url(re.compile(r"/dsa/dijkstra(#spot)?$"))
    await page.wait_for_selector(DSA_READY, timeout=10000)
    await expect(page.get_by_role("heading", name="When to reach for Dijkstra", exact=True)).to_be_visible()
    await page.goto(BASE + "/dsa/tintelix-50", wait_until="load")
    rows = page.locator("table.fifty tbody tr")
    await expect(rows).to_have_count(50)
    await expect(page.locator("table.fifty tbody tr", has_text="Container With Most Water").locator(".lists")).to_have_text("5 of 5")
    await expect(page.locator("table.fifty tbody tr", has_text="Counting Bits").get_by_role("link", name="The bits card")).to_have_attribute("href", "/dsa/patterns#bits")
    two = page.locator("table.fifty tbody tr", has_text="Two Sum")
    await expect(two.get_by_role("link", name="Two Sum")).to_have_attribute("href", "https://leetcode.com/problems/two-sum/")
    await two.get_by_role("link", name="4. Hashing").click()
    await expect(page).to_have_url(re.compile(r"/dsa/hashing(#[a-z-]+)?$"))
    await page.wait_for_selector(DSA_READY, timeout=10000)
    await expect(page.locator(".track .st").nth(2)).to_have_attribute("aria-current", "step")
    await page.goto(BASE + "/dsa/patterns", wait_until="load")
    await expect(page.locator("table.sizes tbody tr")).to_have_count(6)
    await expect(page.locator(".guide-card")).to_have_count(22)
    await expect(page.locator("#card-two-pointers")).to_have_text("Two pointers")
    await expect(page.locator("#bits .dsa-card dd").first).to_have_text("Counting 1 bits, a number that appears once among pairs, subsets written as masks, powers of two")
    return "DSA guides: 3 links on the subject page; Which pattern? walks to union-find, a changed answer leads to Dijkstra and opens its spot step; the Tintelix 50 lists 50 rows, Container With Most Water in 5 of 5, Counting Bits to the bits card, Two Sum to hashing's pattern step; the cheatsheet has 6 size rows, 21 lesson cards and the bits card"

async def dsa_spotting_flow(page):
    await page.goto(BASE + "/dsa/spotting-patterns", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("Which tool does this need?")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    note = page.locator(".dsa-note")
    await page.locator(".track .st").nth(1).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "none", timeout=15000)
    await expect(note).to_have_text("lo met hi: no two numbers add up to 5")
    for i, answer, done, said in [
        (2, "Hashing", "found", "Positions 0 and 1 add up to 5"),
        (3, "Sliding window", "done", "The longest run with no repeats has 3 letters"),
        (4, "Heaps and priority queues", "done", "The top of the heap, 3, is the 2nd largest"),
        (5, "Binary search", "found", "Found 7 at position 3"),
    ]:
        await page.locator(".track .st").nth(i).click()
        await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=10000)
        await page.locator(".dsa-predict").get_by_role("button", name=answer, exact=True).click()
        await expect(page.locator(".dsa-predict.right")).to_be_visible()
        await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", done, timeout=20000)
        await expect(note).to_have_text(said)
    await page.locator(".dsa-form input[name='nums']").fill("2, 4, 6, 8")
    await page.locator(".dsa-form input[name='target']").fill("6")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(note).to_have_text("Found 6 at position 2", timeout=10000)
    await page.locator(".track .st").nth(6).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["45", "10"])
    await expect(page.locator(".dsa-practice a")).to_have_count(0)
    await page.goto(BASE + "/dsa/spotting-patterns/cheatsheet", wait_until="load")
    await expect(page.locator(".sheet-code")).to_contain_text("seen")
    return "DSA lesson 23: the keyword guess misses 1 + 4 and 2 + 3 on an unsorted list; four pattern predictions right (hashing, sliding window, heaps, binary search), each run confirms; a custom search; 45 vs 10; no practice links; cheatsheet"

async def dsa_ladder_flow(page):
    await page.goto(BASE + "/dsa/word-ladder", wait_until="load")
    await expect(page.get_by_role("heading", level=1)).to_have_text("From hit to cog, a letter at a time")
    await page.wait_for_selector(DSA_READY, timeout=10000)
    note = page.locator(".dsa-note")
    await expect(page.locator(".dsa-scene .ts-graph g.ts-gnode")).to_have_count(7)
    await expect(page.locator(".dsa-scene .ts-graph line.ts-edge")).to_have_count(9)
    await page.locator(".track .st").nth(4).click()
    # 33 moves at 700 ms each.
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "done", timeout=40000)
    await expect(note).to_have_text("Every ladder tried: the shortest has 5 words")
    await page.locator(".track .st").nth(5).click()
    await expect(page.locator(".dsa-predict.ask")).to_be_visible(timeout=15000)
    await expect(page.locator(".dsa-scene .ts-queue ol li b")).to_have_text(["lot"])
    await page.locator(".dsa-predict").get_by_role("button", name="Only dog", exact=True).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "found", timeout=20000)
    await expect(note).to_have_text("cog comes off the queue: it's the end word, 5 words from hit")
    await page.locator(".track .st").nth(6).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "pop", timeout=25000)
    await expect(page.locator(".dsa-scene .ts-graph g.ts-badge text", has_text="×")).not_to_have_count(0)
    await page.locator(".track .st").nth(8).click()
    await expect(page.locator(".dsa-scene")).to_have_attribute("data-site", "none", timeout=20000)
    await expect(note).to_have_text("The queue is empty and cog never came off it: 0")
    await page.locator(".dsa-form input[name='begin']").fill("cat")
    await page.locator(".dsa-form input[name='end']").fill("dog")
    await page.locator(".dsa-form input[name='words']").fill("cot, cog, dog")
    await page.locator(".dsa-form").get_by_role("button", name="Run it").click()
    await expect(note).to_have_text("dog comes off the queue: it's the end word, 4 words from cat", timeout=10000)
    await page.locator(".track .st").nth(9).click()
    await expect(page.locator(".dsa-compare b")).to_have_text(["238", "57"])
    await page.locator(".track .st").nth(10).click()
    await expect(page.locator(".dsa-practice a")).to_have_count(2)
    await page.goto(BASE + "/dsa/word-ladder/cheatsheet", wait_until="load")
    await expect(page.locator(".sheet-code div.chg")).to_have_count(1)
    return "DSA lesson 24: 7 words and 9 edges; every ladder finds 5; seen-set prediction right, BFS finds cog at 5; the first version re-queues words (× badges); with no cog the fix answers 0; cat → dog is 4; 238 vs 57; 2 problems; cheatsheet"

async def main() -> None:
    failed = 0
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        for check in [lesson_flow, chart_matches_model, unknown_lesson_404, cheatsheet_numbers, light_pages_skip_engine, cdn_flow, cdn_resume_old_price, cdn_cheatsheet, lesson_switch, latency_flow, latency_cheatsheet, home_start_here, vercel_scripts, lesson_switch_latency, queueing_flow, queueing_cheatsheet, availability_flow, estimation_flow, scaling_flow, lb_flow, proxy_flow, health_flow, session_flow, data_flow, index_flow, repl_flow, shard_flow, ring_flow, bloom_flow, upload_flow, cap_flow, timeline_flow, txn_flow, mq_flow, idem_flow, limit_flow, fanout_flow, gateway_flow, micro_flow, retry_flow, leader_flow, region_flow, method_flow, url_flow, ids_flow, kv_flow, limiter_flow, crawl_flow, search_flow, suggest_flow, notify_flow, feed_flow, chat_flow, nearby_flow, friends_flow, ride_flow, maps_flow, video_flow, sync_flow, objects_flow, email_flow, mqd_flow, metrics_flow, clicks_flow, board_flow, rag_flow, hotel_flow, orders_flow, payment_flow, wallet_flow, exchange_flow, subject_page, sql_subject, sql_walkthrough, sql_meter, sql_report, sql_rewind, sql_beyond_replay, sql_lanes, sql_plan, sql_real_apps, sql_designing, sql_flow, sql_task_cards_flow, api_task_cards_flow, api_task_cards_phone, linux_task_cards_flow, linux_task_cards_phone, sql_task_cards_phone, dsa_pattern_drill_flow, dsa_prediction_cards_flow, dsa_prediction_cards_phone, dsa_bug_card_flow, dsa_bug_card_phone, dsa_guided_card_flow, dsa_guided_card_phone, lab_flow, lab_phone, lab_more_flow, lab_final_flow, lab_free_flow, site_search_flow, site_search_phone, components_fit, linux_walk_phone, dsa_stage_contrast, seo_flow, lesson_split_flow, progress_flow, progress_tabs_flow, sql_timeout, sql_cheatsheet, sql_lessons, api_subject, api_walkthrough, api_tasks, api_module1, api_module2, api_module3, api_module4, api_module5, linux_subject, linux_walkthrough, linux_tasks, linux_module1, linux_module2, linux_module3, linux_module4, linux_module5, linux_module6, net_flow, net_tcpip_flow, net_ip_flow, net_subnet_flow, net_arp_flow, net_dhcp_flow, net_tcpudp_flow, net_handshake_flow, net_ports_flow, net_dns_flow, net_http_flow, net_tls_flow, net_switch_flow, net_routing_flow, net_nat_flow, net_firewall_flow, net_vpn_flow, net_latency_flow, net_bandwidth_flow, ms_subject, ms_module1, ms_module2, ms_module3, ms_module4, ms_module5, ms_module6, dsa_subject, dsa_intro_flow, dsa_practice_flow, dsa_questions_flow, dsa_arrays_flow, dsa_strings_flow, dsa_hashing_flow, dsa_two_pointers_flow, dsa_window_flow, dsa_binary_flow, dsa_recursion_flow, dsa_backtracking_flow, dsa_lists_flow, dsa_stacks_flow, dsa_trees_flow, dsa_bst_flow, dsa_heaps_flow, dsa_tries_flow, dsa_islands_flow, dsa_topo_flow, dsa_dijkstra_flow, dsa_union_flow, dsa_dp1d_flow, dsa_dp_tables_flow, dsa_greedy_flow, dsa_guides_flow, dsa_spotting_flow, dsa_ladder_flow, practice_flow, practice_phone_options, walk_reached_waits, api_practice_flow, linux_practice_flow, sql_practice_flow]:
            ctx = await browser.new_context(viewport={"width": 1440, "height": 900})
            page = await ctx.new_page()
            errors: list[str] = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            try:
                msg = await check(page)
                assert not errors, f"page errors: {errors}"
                print(f"ok: {msg}")
            except Exception as e:  # noqa: BLE001 - report every check
                failed += 1
                print(f"FAIL {check.__name__}: {str(e).splitlines()[0]}")
            await ctx.close()
        await browser.close()
    sys.exit(1 if failed else 0)


asyncio.run(main())
