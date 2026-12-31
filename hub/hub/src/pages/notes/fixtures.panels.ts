// The windows the Notes program opens inside its frame, for the sample note only (fixtures.page.ts): Comments, Version History and
// Page settings with Share & Export. Order and words are the program's own (hoody-notes: document-comments.tsx, document-versions.tsx,
// page-settings-dialog.tsx), which speaks English only. What is changed here holds until the page is loaded again.
interface Reply { who: string; when: string; text: string }
interface Thread extends Reply { mine: boolean; resolved: boolean; replies: Reply[] }
interface Version { revision: number; when: string; who: string; body: readonly Node[] }
interface Kept { threads: Thread[]; versions: Version[] | null; look: Record<string, string> }

const said = (who: string, when: string, text: string, replies: Reply[] = [], resolved = false): Thread => ({ who, when, text, mine: who === 'You', resolved, replies });
const THREADS: Readonly<Record<string, () => Thread[]>> = {
  'Weekly plan': () => [
    said('Mira', '2 hours ago', 'Is Thursday fixed? The backup test needs about an hour before it.', [{ who: 'You', when: '1 hour ago', text: 'Yes, Thursday. The backup test runs first.' }]),
    said('You', '1 hour ago', 'Measure /api/feed again once the index is in.'),
    said('Jonas', 'yesterday', 'The branch is merged.', [], true),
  ],
  'Deploy checklist': () => [said('Jonas', '3 hours ago', 'Add the address of the staging server here.')],
};
const kept = new Map<string, Kept>();
const keptOf = (title: string): Kept => {
  const had = kept.get(title);
  if (had) return had;
  const made: Kept = { threads: THREADS[title]?.() ?? [], versions: null, look: { background: 'none', texture: 'none', width: 'default', surface: 'default', theme: 'auto' } };
  kept.set(title, made);
  return made;
};
/** A new session starts: every sample note has its own comments, versions and look again. */
export function resetPanels(): void { kept.clear(); }
const openOf = (k: Kept): number => k.threads.filter((x) => !x.resolved).length;
/** How many comments of the sample note are open. */
export const openComments = (title: string): number => openOf(keptOf(title));

export const PANEL_LOOK = `[hidden]{display:none!important}.dim{position:fixed;inset:0;background:rgb(0 0 0/.5);z-index:2}.sheet,.win,.ask{position:fixed;z-index:3;box-sizing:border-box;background:var(--card);color:var(--ink);font-size:13px;line-height:1.5}
:root{--card:#f8f8f7;--raise:#e9e9e7;--edge:#b9b8b2;--yes:#edff1f}:root.dark{--card:#1c1c1a;--raise:#2b2b28;--edge:#55554f}
.sheet{inset-block:0;right:0;width:min(420px,100%);display:flex;flex-direction:column;border-left:1px solid var(--line)}.top{position:relative;padding:14px 48px 14px 16px;background:var(--raise);border-bottom:1px solid var(--edge)}.top h2,.pane h2{font-size:20px;margin:0}.quiet{color:var(--mute);margin:0}.close{position:absolute;top:10px;right:10px}
.bar{padding:10px 16px;border-bottom:1px solid var(--line)}.two{display:grid;grid-template-columns:1fr 1fr;gap:6px}.three{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.four{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.list{flex:1;overflow:auto;padding:14px 16px;display:flex;flex-direction:column;gap:12px}.foot{padding:12px 16px;border-top:1px solid var(--line);display:grid;gap:8px}.none{text-align:center;padding:32px 0;color:var(--mute)}
.card{border:1px solid var(--line);padding:12px;border-radius:4px;display:grid;gap:8px}.line{display:flex;align-items:center;gap:8px}.line>.grow{flex:1;min-width:0}.line b{font-weight:600}.words{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}.reply{margin-left:10px;padding-left:12px;border-left:2px solid var(--line)}.tag{font-size:11px;padding:1px 6px;border-radius:3px;background:#dff3e4;color:#17683a}
button{font:500 13px/1.3 Geist,Inter,system-ui,sans-serif;color:var(--ink);background:none;border:1px solid transparent;border-radius:4px;padding:7px 10px;cursor:pointer}button:hover{background:var(--raise)}button.box{background:var(--raise);border-color:var(--edge);text-transform:none}button.main,button[aria-pressed=true]{background:var(--yes);border-color:#141413;color:#141413}button.seg[aria-pressed=true]{background:var(--raise);border-color:transparent;color:var(--ink)}button.bad{background:#c5281c;border-color:#c5281c;color:#fff}button:disabled{opacity:.5;cursor:not-allowed}button:focus-visible,textarea:focus-visible,input:focus-visible{outline:2px solid var(--blue);outline-offset:1px}
textarea,input[type=text]{box-sizing:border-box;width:100%;font:400 13px/1.5 Geist,Inter,system-ui,sans-serif;color:var(--ink);background:transparent;border:1px solid var(--edge);border-radius:4px;padding:8px 10px}textarea{min-height:60px;resize:vertical}input[type=checkbox]{accent-color:var(--blue);width:16px;height:16px;margin:0}
.win{inset:16px;max-width:1068px;max-height:620px;margin:0 auto;display:grid;grid-template-columns:220px 1fr;border:1px solid var(--edge)}.tabs{background:var(--raise);border-right:1px solid var(--line);padding:16px 10px;display:flex;flex-direction:column;gap:2px;overflow:auto}.tabs button{text-align:start}.tabs small{padding:10px 10px 4px;color:var(--mute)}.pane{overflow:auto;padding:24px 40px 32px;display:grid;gap:18px;align-content:start}.field{display:grid;gap:8px}.field>b{font-weight:600}.group{border:1px solid var(--line);padding:14px 16px;display:grid;gap:10px}.wrap{display:flex;flex-wrap:wrap;gap:8px}.end{display:flex;justify-content:flex-end;gap:8px}label.line{cursor:pointer}
.ask{inset:0;margin:auto;width:min(440px,calc(100% - 32px));height:fit-content;padding:20px;border:1px solid var(--edge);display:grid;gap:12px;z-index:5}.ask h2{margin:0}.dim.over{z-index:4}.toast{position:fixed;z-index:6;left:50%;bottom:20px;transform:translateX(-50%);max-width:calc(100% - 32px);box-sizing:border-box;background:var(--ink);color:var(--card);font-size:13px;line-height:1.5;padding:10px 14px;border-radius:4px}
@media(max-width:640px){.win{grid-template-columns:1fr;grid-template-rows:auto 1fr;max-height:none}.win{background:linear-gradient(var(--raise),var(--raise)) top/100% 50px no-repeat var(--card)}.tabs{flex-direction:row;border-right:0;border-bottom:1px solid var(--line);margin-right:48px;padding:8px}.tabs small{display:none}.tabs button{flex:none}.pane{padding:18px 16px 24px}.four{grid-template-columns:1fr 1fr}}`;

type Props = Partial<{ class: string; text: string; label: string; press: () => void; pressed: boolean; off: boolean; tip: string }>;

/** Opens what the Hub asks for in the sample's frame. `count` hears how many comments are open after each change. */
export function samplePanels(win: Window & typeof globalThis, doc: Document, title: string, count: (open: number) => void): (door: string) => void {
  const main = doc.querySelector('main') as HTMLElement;
  const k = keptOf(title);
  let layer: HTMLElement | null = null;
  let asking: HTMLElement | null = null;

  const el = (tag: string, p: Props = {}, ...kids: readonly (Node | string | null)[]): HTMLElement => {
    const e = doc.createElement(tag);
    if (p.class) e.className = p.class;
    if (p.text !== undefined) e.textContent = p.text;
    if (p.label) e.setAttribute('aria-label', p.label);
    if (p.tip) e.title = p.tip;
    if (p.pressed !== undefined) e.setAttribute('aria-pressed', String(p.pressed));
    if (p.off) e.setAttribute('disabled', '');
    if (tag === 'button') e.setAttribute('type', 'button');
    if (p.press) e.addEventListener('click', p.press);
    e.append(...kids.filter((x): x is Node | string => x !== null));
    return e;
  };
  const button = (text: string, press: () => void, p: Props = {}) => el('button', { text, press, ...p });
  const toast = (text: string) => {
    doc.querySelector('.toast')?.remove();
    const e = el('div', { class: 'toast', text });
    e.setAttribute('role', 'status');
    doc.body.append(e);
    win.setTimeout(() => e.remove(), 4000);
  };
  const close = () => { asking?.remove(); asking = null; layer?.remove(); layer = null; main.inert = false; main.focus(); };
  const put = (box: HTMLElement, name: string) => {
    layer?.remove();
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', name);
    layer = el('div', {}, el('div', { class: 'dim', press: close }), box);
    main.inert = true;
    doc.body.append(layer);
  };
  const focusFirst = (sel = 'button,textarea') => layer?.querySelector<HTMLElement>(sel)?.focus();
  const x = () => button('✕', close, { class: 'close', label: 'Close' });
  const confirm = (head: string, body: string, yes: string, bad: boolean, go: () => void) => {
    const shut = () => { asking?.remove(); asking = null; focusFirst(); };
    const box = el('div', { class: 'ask' }, el('h2', { text: head }), el('p', { class: 'quiet', text: body }),
      el('div', { class: 'end' }, button('Cancel', shut, { class: 'box' }), button(yes, () => { shut(); go(); }, { class: bad ? 'bad' : 'main' })));
    box.setAttribute('role', 'alertdialog');
    box.setAttribute('aria-label', head);
    asking = el('div', {}, el('div', { class: 'dim over', press: shut }), box);
    doc.body.append(asking);
    box.querySelector<HTMLElement>('button')?.focus();
  };

  // Comments
  const comments = (resolved = false) => {
    const again = () => { count(openOf(k)); comments(resolved); focusFirst('.seg'); };
    const thread = (c: Thread): HTMLElement => {
      const answer = el('div', {});
      const field = el('textarea', { label: 'Write a reply' }) as HTMLTextAreaElement;
      field.placeholder = 'Write a reply...';
      const ask = button('Reply', () => {
        answer.replaceChildren(field, el('div', { class: 'line' },
          button('Reply', () => { const text = field.value.trim(); if (text) { c.replies.push({ who: 'You', when: 'just now', text }); again(); } }, { class: 'main' }),
          button('Cancel', () => answer.replaceChildren(ask))));
        field.focus();
      });
      answer.append(ask);
      const by = (r: Reply) => el('span', { class: 'grow' }, el('b', { text: r.who }), ' ', el('span', { class: 'quiet', text: r.when }));
      return el('div', { class: 'card' },
        el('div', { class: 'line' }, by(c), c.resolved ? el('span', { class: 'tag', text: 'Resolved' }) : button('Resolve', () => { c.resolved = true; again(); }),
          c.mine ? button('Delete', () => { k.threads.splice(k.threads.indexOf(c), 1); again(); }) : null),
        el('p', { class: 'words', text: c.text }),
        ...c.replies.map((r) => el('div', { class: 'reply' }, by(r), el('p', { class: 'words', text: r.text }))),
        c.resolved ? null : answer);
    };
    const shown = k.threads.filter((c) => c.resolved === resolved);
    const field = el('textarea', { label: 'Add a comment' }) as HTMLTextAreaElement;
    field.placeholder = 'Add a comment...';
    const add = button('Add Comment', () => { k.threads.push(said('You', 'just now', field.value.trim())); resolved = false; again(); }, { class: 'box', off: true });
    field.addEventListener('input', () => add.toggleAttribute('disabled', !field.value.trim()));
    put(el('div', { class: 'sheet' },
      el('div', { class: 'top' }, el('h2', { text: 'Comments' }), el('p', { class: 'quiet', text: 'Discuss this document with inline comment threads.' }), x()),
      el('div', { class: 'bar two' },
        button(`Open (${openOf(k)})`, () => { comments(false); focusFirst('.seg'); }, { class: 'seg', pressed: !resolved }),
        button(`Resolved (${k.threads.length - openOf(k)})`, () => { comments(true); focusFirst('.seg'); }, { class: 'seg', pressed: resolved })),
      el('div', { class: 'list' }, ...(shown.length ? shown.map(thread) : [el('p', { class: 'none', text: resolved ? 'No resolved comments yet.' : 'No open comments yet.' })])),
      el('div', { class: 'foot' }, field, add)), 'Comments');
  };

  // Version History
  const history = (): Version[] => {
    if (k.versions) return k.versions;
    const earlier = (less: number) => { const c = main.cloneNode(true) as HTMLElement; for (let i = 0; i < less && c.childElementCount > 1; i++) c.lastElementChild?.remove(); return [...c.childNodes]; };
    k.versions = [{ revision: 2, when: 'Yesterday, 16:20', who: 'by You and Atlas Bot', body: earlier(1) }, { revision: 1, when: 'Monday, 09:05', who: 'by You', body: earlier(3) }];
    return k.versions;
  };
  const snapshot = (): Version => {
    const list = history();
    const made = { revision: Math.max(0, ...list.map((v) => v.revision)) + 1, when: 'Just now', who: 'by You', body: [...main.cloneNode(true).childNodes] };
    list.unshift(made);
    return made;
  };
  const versions = () => {
    const list = history();
    put(el('div', { class: 'sheet' },
      el('div', { class: 'top' }, el('h2', { text: 'Version History' }), el('p', { class: 'quiet', text: 'Create snapshots and restore previous revisions.' }), x()),
      el('div', { class: 'bar' }, button('Create Snapshot', () => { snapshot(); versions(); focusFirst('.box'); toast('Snapshot created'); }, { class: 'box' })),
      el('div', { class: 'list' }, ...(list.length ? list.map((v) => el('div', { class: 'card' }, el('div', { class: 'line' },
        el('span', { class: 'grow' }, el('b', { text: `Revision ${v.revision}` }), el('p', { class: 'quiet', text: v.when }), el('p', { class: 'quiet', text: v.who })),
        button('Restore', () => confirm(`Restore revision ${v.revision}?`, 'The document content is replaced with this revision for everyone. The current content is saved as a new snapshot first, so you can restore it later.', 'Restore', false, () => {
          const backup = snapshot();
          main.replaceChildren(...v.body.map((n) => n.cloneNode(true)));
          close();
          toast(`Revision ${v.revision} restored. The previous content is saved as revision ${backup.revision}.`);
        }), { class: 'box', label: `Restore revision ${v.revision}` }),
        button('Delete', () => confirm(`Delete revision ${v.revision}?`, 'This snapshot is removed for everyone and cannot be recovered. The document itself does not change.', 'Delete', true, () => {
          list.splice(list.indexOf(v), 1);
          versions();
          focusFirst('.box');
          toast(`Revision ${v.revision} deleted`);
        }), { label: `Delete revision ${v.revision}` })))) : [el('p', { class: 'none', text: 'No snapshots yet. Create one to save the current state.' })]))), 'Version History');
  };

  // Page settings, with Share & Export
  const wear = () => {
    const ground: Record<string, string> = { preset: '#f6efdf', solid: '#f8f5eb', gradient: 'linear-gradient(135deg,#fdf1dc,#dfeefc)' };
    const texture: Record<string, string> = { paper: 'linear-gradient(rgb(0 0 0/.02),rgb(0 0 0/.02))', dots: 'radial-gradient(rgb(128 128 128/.35) 1px,transparent 1px)', grid: 'linear-gradient(rgb(128 128 128/.2) 1px,transparent 1px),linear-gradient(90deg,rgb(128 128 128/.2) 1px,transparent 1px)' };
    const { background = 'none', texture: over = 'none', width = 'default', surface = 'default' } = k.look;
    const b = doc.body.style;
    b.background = ground[background] ?? '';
    if (texture[over]) { b.backgroundImage = [texture[over], ground[background]?.startsWith('linear') ? ground[background] : ''].filter(Boolean).join(','); b.backgroundSize = over === 'paper' ? '' : '16px 16px'; }
    main.style.maxWidth = width === 'full' ? 'none' : width === 'wide' ? '900px' : '';
    main.style.outline = surface === 'elevated' ? '1px solid var(--line)' : ''; // a line, not a shadow: performance mode has none
  };
  const copy = async (text: string) => {
    const done = await win.navigator.clipboard.writeText(text).then(() => true, () => false);
    toast(done ? 'Link copied to clipboard' : 'The link could not be copied.');
  };
  const TABS = [['general', 'General'], ['background', 'Background'], ['layout', 'Layout'], ['share', 'Share & Export'], ['danger', 'Danger']] as const;
  let exporting = 'auto';
  const settings = (at: string) => {
    const next = { ...k.look };
    const choice = (name: string, key: string, options: readonly string[], cls: string) => {
      const row = el('div', { class: cls });
      const draw = () => row.replaceChildren(...options.map((o) => button(o[0]!.toUpperCase() + o.slice(1), () => { next[key] = o; draw(); }, { class: 'box', pressed: next[key] === o })));
      draw();
      return el('div', { class: 'field' }, el('b', { text: name }), row);
    };
    const end = () => el('div', { class: 'end' }, button('Close', close, { class: 'box' }), button('Save', () => { k.look = next; wear(); close(); toast('Page settings saved'); }, { class: 'main' }));
    const input = (name: string, value: string, hint = '') => { const i = el('input', { label: name }) as HTMLInputElement; i.type = 'text'; i.value = value; i.placeholder = hint; return el('div', { class: 'field' }, el('b', { text: name }), i); };
    const check = (text: string, on: boolean) => { const i = el('input') as HTMLInputElement; i.type = 'checkbox'; i.checked = on; return el('label', { class: 'line' }, i, text); };
    const head = (text: string, line: string) => el('div', {}, el('h2', { text }), el('p', { class: 'quiet', text: line }));
    const file = () => toast('This is a sample note: there is no file to export.');
    const modes = el('div', { class: 'three' });
    const drawModes = () => modes.replaceChildren(...['auto', 'light', 'dark'].map((m) => button(m[0]!.toUpperCase() + m.slice(1), () => { exporting = m; drawModes(); }, { class: 'box', pressed: exporting === m })));
    drawModes();
    const link = `${win.parent.location.href.split('#')[0]}#/notes`;
    const body: Record<string, () => (HTMLElement | null)[]> = {
      general: () => [head('General', 'Page identity, icon, and safe alias.'), input('Name', title), input('Alias', '', 'project-notes'),
        el('div', { class: 'field' }, el('b', { text: 'Place' }), el('div', {}, button('Move to…', () => undefined, { class: 'box', off: true, tip: 'In this sample, use "Move to section…" in the menu of the note.' }))), end()],
      background: () => [head('Background', 'Apply expressive page visuals with safe structured styles.'), choice('Background Mode', 'background', ['none', 'preset', 'solid', 'gradient'], 'four'), choice('Texture', 'texture', ['none', 'paper', 'dots', 'grid'], 'four'), end()],
      layout: () => [head('Layout', 'Content width, surface, and page theme mode.'), choice('Content Width', 'width', ['default', 'wide', 'full'], 'three'), choice('Content Surface', 'surface', ['default', 'elevated', 'flat'], 'three'), choice('Theme Mode', 'theme', ['auto', 'light', 'dark'], 'three'),
        el('p', { class: 'quiet', text: 'Auto inherits the notebook appearance. Light/dark allows per-note delivery overrides.' }), end()],
      share: () => [head('Share & Export', 'Generate safe links and ticketed HTML exports.'),
        el('div', { class: 'group' }, el('b', { text: 'Links' }), el('div', { class: 'wrap' }, button('Copy link', () => void copy(link), { class: 'box' }), button('Copy read-only', () => void copy(`${link}?mode=readonly`), { class: 'box' }), button('Copy alias link', () => undefined, { class: 'box', off: true }))),
        el('div', { class: 'group' }, el('b', { text: 'Export Options' }), check('Include comments appendix', false), check('Include note background in HTML export', true), el('p', { class: 'quiet', text: 'Export Theme Mode' }), modes),
        el('div', { class: 'wrap' }, button('Export Markdown', file, { class: 'box' }), button('Export HTML (Secure)', file, { class: 'main' }), button('Export with sub-pages (.zip)', file, { class: 'box' }))],
      danger: () => [head('Danger Zone', 'Destructive page actions.'), el('div', { class: 'group' }, el('p', { class: 'quiet', text: 'The page goes to the trash with everything in it. You can restore it from the trash for 30 days.' }),
        el('div', {}, button('Delete page', () => undefined, { class: 'bad', off: true, tip: 'In this sample, use "Delete note…" in the menu of the note.' })))],
    };
    const tab = ([id, name]: readonly [string, string]) => button(name, () => { settings(id); focusFirst('.tabs [aria-pressed=true]'); }, { pressed: id === at });
    put(el('div', { class: 'win' }, el('div', { class: 'tabs' }, el('small', { text: 'Page' }), ...TABS.slice(0, 3).map(tab), el('small', { text: 'Delivery' }), ...TABS.slice(3).map(tab)),
      el('div', { class: 'pane' }, ...(body[at] ?? body.general!)()), x()), 'Page settings');
  };

  doc.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !layer) return;
    e.preventDefault();
    if (asking) { asking.remove(); asking = null; focusFirst(); } else close();
  });
  wear();
  return (door) => {
    if (door === 'comments') { comments(); focusFirst('.seg'); }
    else if (door === 'versions') { versions(); focusFirst('.box'); }
    else if (door === 'share' || door === 'export' || door === 'settings') { settings(door === 'settings' ? 'general' : 'share'); focusFirst('.tabs [aria-pressed=true]'); }
  };
}
