# Browser test of the admin UI + public pages. Run from the repo root:  python3 test/e2e/admin.e2e.py
import re, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright, expect
PORT = 4173; BASE = f"http://localhost:{PORT}"
srv = subprocess.Popen(["node", "test/e2e/server.mjs"], env={"PORT": str(PORT), "PATH": "/usr/bin:/usr/local/bin:/bin"}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
for _ in range(50):
    try: urllib.request.urlopen(BASE + "/admin/"); break
    except Exception: time.sleep(0.2)
errors = []
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page()
        pg.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
        pg.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" and "409" not in m.text else None)  # 409 = the deliberate "incomplete table cannot publish" check
        pg.on("dialog", lambda d: d.accept())
        pg.route(re.compile(r"https://fonts\.(googleapis|gstatic)\.com/.*"), lambda r: r.fulfill(status=200, content_type="text/css", body=""))  # stub web fonts: keeps the run offline-safe
        pg.goto(BASE + "/admin/"); expect(pg.locator("h1")).to_have_text("Overview")
        # taxonomy
        pg.goto(BASE + "/admin/#/taxonomy"); expect(pg.locator("h1")).to_have_text("Taxonomy")
        form = pg.locator("section", has=pg.locator("h2", has_text="Categories")).locator("form")
        form.locator("[name=name]").fill("Accounting"); form.locator("[name=slug]").fill("accounting"); form.locator("button").click()
        expect(pg.get_by_role("cell", name="Accounting", exact=True)).to_be_visible()
        # vendors
        for slug, name in [("alpha", "Alpha"), ("bravo", "Bravo")]:
            pg.goto(BASE + "/admin/#/vendors/new"); expect(pg.locator("h1")).to_have_text("New vendor"); pg.fill("[name=name]", name); pg.fill("[name=slug]", slug); pg.fill("[name=website_url]", f"https://{slug}.example.com"); pg.fill("[name=summary]", f"{name} is a test vendor.")
            pg.click("button:has-text('Save')"); expect(pg.locator("h1")).to_have_text(name)
            pg.click("button:has-text('Publish')"); expect(pg.locator("span.tag.published").first).to_be_visible()
            pg.fill("form [name=plan_name]", "Pro"); pg.fill("form [name=price_amount]", "12.50"); pg.fill("form [name=source_url]", f"https://{slug}.example.com/pricing"); pg.fill("form [name=unit]", "per user")
            pg.click("button:has-text('Add price')"); expect(pg.locator("td", has_text="USD 12.50 per user")).to_be_visible()
        # article with hostile title, full workflow
        pg.goto(BASE + "/admin/#/articles/new"); expect(pg.locator("h1")).to_have_text("New article"); pg.fill("[name=slug]", "erp-tco"); pg.fill("[name=title]", "ERP TCO <img src=x onerror=window.__xss=1>")
        pg.fill("[name=summary]", "How to structure ERP total cost."); pg.fill("[name=body_md]", "## Costs\n\nList **one-time** and recurring costs.\n\n- License\n- Training"); pg.fill("[name=seo_description]", "Structure ERP total cost of ownership.")
        pg.select_option("[name=category_id]", label="Accounting"); pg.click("button:has-text('Save')"); expect(pg.locator("h2", has_text="Workflow")).to_be_visible()
        assert pg.evaluate("window.__xss") is None, "XSS executed in admin"
        r = pg.request.get(BASE + "/cost-guides/erp-tco/"); assert r.status == 404, "draft must be hidden"
        pg.click("button:has-text('Send to review')"); expect(pg.locator("h2 span.tag").first).to_have_text("in review")
        pg.click("button:has-text('Publish')"); expect(pg.locator("h2 span.tag").first).to_have_text("published")
        r = pg.request.get(BASE + "/cost-guides/erp-tco/"); html = r.text(); assert r.status == 200 and "&lt;img src=x" in html and "<img src=x" not in html, "published page / escaping"
        # comparison
        pg.goto(BASE + "/admin/#/comparisons/new"); expect(pg.locator("h1")).to_have_text("New comparison"); pg.fill("[name=title]", "Alpha vs Bravo"); pg.fill("[name=slug]", "alpha-vs-bravo"); pg.fill("[name=summary]", "Side by side."); pg.fill("[name=methodology]", "Read vendor docs on the dates shown.")
        pg.click("button:has-text('Save')"); expect(pg.locator("h2", has_text="Table")).to_be_visible()
        pg.fill("form:has(button:has-text('Add criterion')) [name=label]", "SSO"); pg.click("button:has-text('Add criterion')"); expect(pg.locator("span.tag", has_text="SSO")).to_be_visible()
        for name in ["Alpha", "Bravo"]:
            pg.select_option("[name=vendor_id]", label=name); pg.click("button:has-text('Add product')"); expect(pg.locator("span.tag", has_text=name)).to_be_visible()
        pg.click("button:has-text('Publish')"); expect(pg.locator("#msg p.bad")).to_contain_text("every product needs a sourced value")
        for i in range(2):
            pg.locator("button:has-text('Set')").first.click(); pg.fill("#cellform [name=value]", "Included on paid plans"); pg.fill("#cellform [name=source_url]", f"https://alpha.example.com/docs/{i}")
            pg.click("button:has-text('Save fact')"); time.sleep(0.3)
        pg.click("button:has-text('Publish')"); expect(pg.locator("h2 span.tag").first).to_have_text("published")
        c = pg.request.get(BASE + "/compare/alpha-vs-bravo/").text(); assert "Included on paid plans" in c and "checked" in c and "rel=\"noopener noreferrer nofollow\"" in c and "can change" in c, c[:3000]
        v = pg.request.get(BASE + "/vendors/alpha/").text(); assert "USD 12.50" in v and "alpha.example.com/pricing" in v
        sm = pg.request.get(BASE + "/sitemap.xml").text(); assert "/vendors/alpha/" in sm and "/compare/alpha-vs-bravo/" in sm and "/cost-guides/erp-tco/" in sm
        # media upload (1x1 PNG)
        import base64, pathlib
        png = pathlib.Path("/tmp/t.png"); png.write_bytes(base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="))
        pg.goto(BASE + "/admin/#/media"); expect(pg.locator("h1")).to_have_text("Media"); pg.set_input_files("input[type=file]", str(png)); pg.fill("[name=alt]", "Pixel"); pg.click("button:has-text('Upload')"); expect(pg.locator("code")).to_contain_text("![Pixel](/media/")
        # overview, prompt builder, AI import (Markdown normalised), preview, activity log
        pg.goto(BASE + "/admin/#/overview"); expect(pg.locator("h1")).to_have_text("Overview"); expect(pg.locator(".kpi").first).to_be_visible()
        pg.goto(BASE + "/admin/#/prompt"); expect(pg.locator("h1")).to_have_text("Prompt Builder")
        pg.fill("[name=title]", "SaaS pricing models explained"); pr = pg.input_value("textarea.out")
        assert "WarihKarya" in pr and "@@ Body" in pr and "SaaS pricing models explained" in pr and "Cost Guides" in pr and "[VERIFY:" in pr and "NOT supported: tables" in pr, pr[:400]
        pg.locator("label.cb", has_text="Alpha").locator("input").check(); expect(pg.locator("textarea.out")).to_have_value(re.compile(r"alpha\.example\.com/pricing"))
        pg.locator("button.kind", has_text="Vendor profile").click(); assert "Summary" in pg.input_value("textarea.out") and "no ratings" in pg.input_value("textarea.out").lower()
        ai = "```markdown\n@@ Title\nSaaS Pricing Models Explained\n@@ Slug\nsaas-pricing\n@@ Pillar\nCost Guides\n@@ Summary\nHow per-seat and usage pricing differ.\n@@ Body\n# SaaS Pricing Models Explained\n\n## Models\n\n1. Per seat\n2. Usage based *only*\n\n| Model | Fits |\n|---|---|\n| Seat | Stable teams |\n\n## Sources\n- [Vendor](https://alpha.example.com/pricing) - checked 2026-12-01\n@@ Tags\nsaas, pricing\n@@ Verified date\n2026-12-01\n@@ SEO title\nSaaS Pricing Models\n@@ SEO description\nCompare per-seat and usage pricing for business software.\n@@ Editor notes\n- check seat counts\n```"
        pg.goto(BASE + "/admin/#/articles/new"); expect(pg.locator("h1")).to_have_text("New article"); pg.locator(".imp textarea").fill(ai); pg.click("button:has-text('Fill all fields')")
        expect(pg.locator(".ok-box")).to_contain_text("fields filled"); assert pg.input_value("[name=slug]") == "saas-pricing" and pg.input_value("[name=pillar]") == "cost-guides"
        bd = pg.input_value("[name=body_md]"); assert "- Per seat" in bd and "| Model" not in bd and "*only*" not in bd and not bd.startswith("# "), bd
        assert pg.input_value("[name=seo_title]").endswith("| WarihKarya"); expect(pg.locator(".note-box").first).to_be_visible()
        pg.click("button:has-text('Save')"); expect(pg.locator("h2", has_text="Workflow")).to_be_visible()
        pg.click("button[role=tab]:has-text('Preview')"); expect(pg.locator(".pv h2").first).to_have_text("Models"); expect(pg.locator(".pv li").first).to_have_text("Per seat")
        pg.goto(BASE + "/admin/#/articles?status=draft"); expect(pg.locator("tbody tr", has_text="SaaS Pricing Models Explained")).to_be_visible()
        pg.goto(BASE + "/admin/#/activity"); expect(pg.locator("h1")).to_have_text("Activity log"); expect(pg.locator("td", has_text="Created article").first).to_be_visible()
        # access boundary
        assert pg.request.get(BASE + "/admin/").headers.get("x-robots-tag", "").startswith("noindex")
        pg.request.get(BASE + "/__who?e="); assert pg.request.get(BASE + "/admin/").status == 401 and pg.request.get(BASE + "/api/admin/articles").status == 401
        pg.request.get(BASE + "/__who?e=x@evil.com"); assert pg.request.get(BASE + "/admin/admin.js").status == 403
        pg.request.get(BASE + "/__who?e=admin@warihkarya.com")
        pg.screenshot(path="/tmp/admin-shot.png"); b.close()
finally:
    srv.terminate()
if errors: print("BROWSER ERRORS:", *errors, sep="\n  "); sys.exit(1)
print("E2E OK")
