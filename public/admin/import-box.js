// "Import from AI" box: paste the whole reply of the Prompt Builder prompt (blocks of `@@ Label`) and the form fields fill in one go.
import { h, icon } from './lib.js';
import { parseFields } from './fields.js';

/** apply(parsed) -> { cancelled?, filled[], warnings[], notes, skipped[] }. Pasting text that contains @@ markers runs the import immediately. */
export function importBox({ apply, hint, open = false }) {
  const ta = h('textarea', { rows: 4, spellcheck: 'false', 'aria-label': 'Paste the AI reply', placeholder: 'Paste the whole AI reply here and the fields fill in at once.\n@@ Title\n\u2026\n@@ Body\n\u2026' });
  const out = h('div', { class: 'imp-out', 'aria-live': 'polite' });
  const run = (src) => {
    const p = parseFields(src); const n = Object.keys(p.fields).length;
    if (!n) { out.replaceChildren(h('p', { class: 'bad-box', role: 'alert' }, p.unknown.length ? `No known markers. Not recognised: ${p.unknown.join(', ')}. Use the prompt from the Prompt Builder so the names match.` : 'No "@@ Field name" markers found. Copy the whole AI reply, including the lines that start with @@.')); return; }
    const r = apply(p);
    if (r.cancelled) { out.replaceChildren(h('p', { class: 'bad-box' }, 'Import cancelled. Nothing was changed.')); return; }
    const warnings = [...(r.warnings || []), ...(p.unknown.length ? [`Ignored unknown markers: ${p.unknown.join(', ')}.`] : [])];
    out.replaceChildren(...[h('p', { class: 'ok-box', role: 'status' }, `${r.filled.length} field${r.filled.length === 1 ? '' : 's'} filled: ${r.filled.join(', ')}.`),
      warnings.length ? h('ul', { class: 'note-list' }, warnings.map((w) => h('li', {}, w))) : null,
      r.skipped?.length ? h('small', { class: 'dim block' }, `Skipped (empty): ${r.skipped.join(', ')}.`) : null,
      r.notes ? h('div', { class: 'note-box' }, h('b', {}, 'AI notes for the editor'), ' (not copied into any field):', h('div', { class: 'pre' }, r.notes)) : null].filter(Boolean));
  };
  ta.addEventListener('paste', (e) => { const t = e.clipboardData?.getData('text') || ''; if (/^\s*@@/m.test(t)) { e.preventDefault(); ta.value = t; run(t); } });
  const go = h('button', { type: 'button', onclick: () => run(ta.value) }, 'Fill all fields'); const clear = h('button', { type: 'button', class: 'g', onclick: () => { ta.value = ''; out.replaceChildren(); } }, 'Clear');
  return h('details', { class: 'card2 imp', open }, h('summary', {}, icon('spark', 16), h('b', {}, 'Import from AI'), h('small', { class: 'dim' }, 'paste the reply of a Prompt Builder prompt')), ta,
    h('div', { class: 'row' }, go, clear, h('small', { class: 'dim' }, hint || 'Fields marked "-" are skipped; fields missing from the text stay as they are.')), out);
}
