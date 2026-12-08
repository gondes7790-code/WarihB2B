# WarihKarya Editorial Studio

The `/admin/` workspace now includes an AutoTur-inspired editorial workflow adapted to WarihKarya's B2B portal.

## Article editor
- Markdown source editor with a local preview.
- Supported preview syntax: H2/H3 headings (a source `#` is rendered as a section heading), paragraphs, bold, italic, inline code, lists, blockquotes, pipe tables, horizontal rules, fenced code and HTTPS links.
- HTML is not interpreted by the preview.
- AI response importer recognises `@@` field markers and fills matching article fields. Pasting a complete structured response triggers parsing automatically. Imported content is not saved or published until the editor explicitly saves it.

## Prompt Studio
- Dedicated `#/prompt` screen.
- Brief builder is tailored to the four WarihKarya pillars: Software Reviews, Cost Guides, Templates & Tools, and Industries.
- Inputs cover working title, content format, audience, reader outcome, source material, constraints and whether current-source research is permitted.
- Generated prompt requests the exact `@@` output markers consumed by the article importer.
- Editorial rules prohibit fabricated product features, prices, ROI, integrations, benchmarks, testing claims and unsupported comparisons.

## Security and scope
- This is an admin UI enhancement only. It does not change Cloudflare Access, Worker authentication, API authorization, database schema, publishing workflow, or public routes.
- The prompt is generated in the browser. No AI provider API key or direct AI call is added.
- The Markdown preview builds DOM nodes using text nodes and safe HTTPS links; it does not inject article source as HTML.
