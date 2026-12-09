# Browser test of the Visitors screen. Run from the repo root:  python3 test/e2e/stats.e2e.py
import json, re, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright, expect
PORT = 4174; BASE = f"http://localhost:{PORT}"
srv = subprocess.Popen(["node", "test/e2e/server.mjs"], env={"PORT": str(PORT), "PATH": "/usr/bin:/usr/local/bin:/bin"}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
for _ in range(50):
    try: urllib.request.urlopen(BASE + "/admin/"); break
    except Exception: time.sleep(0.2)
def hit(path, ip, ua="Mozilla/5.0 (Windows NT 10.0) Chrome/120", ref=""):
    rq = urllib.request.Request(BASE + "/api/analytics/collect", data=json.dumps({"p": path, "r": ref}).encode(), method="POST", headers={"Origin": BASE, "User-Agent": ua, "X-Forwarded-For": ip, "Content-Type": "text/plain"})
    urllib.request.urlopen(rq)
errors = []
try:
    for i, p in enumerate(["/", "/cost-guides/erp-tco/", "/vendors/"]): hit(p, f"198.51.100.{i}", ref="https://www.google.com/" if i == 0 else "")
    with sync_playwright() as pw:
        b = pw.chromium.launch(); pg = b.new_page(viewport={"width": 1100, "height": 900})
        pg.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
        pg.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
        pg.route(re.compile(r"https://fonts\.(googleapis|gstatic)\.com/.*"), lambda r: r.fulfill(status=200, content_type="text/css", body=""))
        pg.goto(BASE + "/admin/"); expect(pg.locator("h1")).to_have_text("Overview")
        expect(pg.locator(".traffic")).to_contain_text("Visitors, last 7 days")
        pg.locator(".ni[data-k=stats]").click(); expect(pg.locator("h1")).to_have_text("Visitors")
        expect(pg.locator(".kpis")).to_contain_text("Pageviews"); expect(pg.locator("svg.chart")).to_be_visible()
        expect(pg.locator(".kpis .btn-k").nth(1).locator("b")).to_have_text("3")
        expect(pg.locator("table")).to_contain_text("/cost-guides/erp-tco/")
        pg.select_option("select[aria-label=Section]", "vendors"); expect(pg.locator(".note-box")).to_contain_text("Filter active")
        pg.screenshot(path="/tmp/stats.png", full_page=True)
        b.close()
finally:
    srv.terminate()
print("ERRORS:", errors); assert not errors; print("stats e2e OK")
