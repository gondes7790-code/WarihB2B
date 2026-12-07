// Tiny Markdown subset -> HTML. Everything is HTML-escaped FIRST, so stored content can never inject markup (stored-XSS safe by construction).
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const SAFE_URL = /^(https:\/\/|http:\/\/|\/)[^\s"'<>`\\]*$/;

function inline(escaped: string): string {
  return escaped
    .replace(/\[([^\]]{1,200})\]\(([^)\s]{1,500})\)/g, (_m, text: string, url: string) => {
      const raw = url.replace(/&amp;/g, '&');
      if (!SAFE_URL.test(raw)) return text;
      const external = /^https?:/.test(raw);
      return `<a href="${esc(raw)}"${external ? ' rel="noopener noreferrer nofollow"' : ''}>${text}</a>`;
    })
    .replace(/\*\*([^*]{1,200})\*\*/g, '<strong>$1</strong>');
}

export function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
}

export function renderMarkdown(md: string): { html: string; headings: { id: string; text: string }[] } {
  const lines = String(md ?? '').replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = []; const headings: { id: string; text: string }[] = [];
  let para: string[] = []; let list: string[] = [];
  const flushP = () => { if (para.length) { out.push(`<p>${inline(esc(para.join(' ')))}</p>`); para = []; } };
  const flushL = () => { if (list.length) { out.push(`<ul class="check-list">${list.map((i) => `<li>${inline(esc(i))}</li>`).join('')}</ul>`); list = []; } };
  for (const line of lines) {
    // Image on its own line, only from our own media library: ![alt](/media/<uuid>.png|jpg|webp)
    const img = line.trim().match(/^!\[([^\]]{0,200})\]\((\/media\/[0-9a-f-]{36}\.(?:png|jpg|webp))\)$/);
    if (img) { flushP(); flushL(); out.push(`<figure><img src="${img[2]}" alt="${esc(img[1])}" loading="lazy"></figure>`); continue; }
    const h = line.match(/^(##|###)\s+(.{1,160})$/);
    const li = line.match(/^[-*]\s+(.{1,500})$/);
    if (h) {
      flushP(); flushL();
      const level = h[1].length; const id = slugify(h[2]) || `s${headings.length + 1}`;
      if (level === 2) headings.push({ id, text: h[2] });
      out.push(`<h${level} id="${esc(id)}">${inline(esc(h[2]))}</h${level}>`);
    } else if (li) { flushP(); list.push(li[1]); }
    else if (!line.trim()) { flushP(); flushL(); }
    else { flushL(); para.push(line.trim()); }
  }
  flushP(); flushL();
  return { html: out.join('\n'), headings };
}
