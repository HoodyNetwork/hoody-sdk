// The element of a settings section (`data-section`), or of a part inside one (`data-place`: Antigravity in Your own plans),
// for the web's scroll and focus helpers. The terminal sibling (sectionEl.term.ts) answers null: a terminal Hub reaches a
// section through `?section=` (its SettingsPage follows it).
export function sectionEl(id: string, inner = ''): HTMLElement | null {
  const name = CSS.escape(id);
  const el = document.querySelector<HTMLElement>(`[data-section="${name}"]`) ?? document.querySelector<HTMLElement>(`[data-section] [data-place="${name}"]`);
  // A part has no title of its own: what is asked inside it is then its card's.
  return inner ? el?.querySelector<HTMLElement>(inner) ?? el?.closest('[data-section]')?.querySelector<HTMLElement>(inner) ?? null : el;
}
