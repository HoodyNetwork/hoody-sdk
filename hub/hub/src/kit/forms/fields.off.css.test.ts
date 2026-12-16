// An off Switch or Checkbox, read from source: only its track or box fades; its label takes the off ink every other
// field uses, so it is never fainter than the muted caption under it (a faded label shows dimmer than that caption in
// dark). An off text area has no resize handle, like a read-only one; an off Select keeps its chevron, dimmed.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const CSS = readFileSync(join(import.meta.dirname, 'fields.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The bodies of every top-level rule whose selector list holds exactly `sel`, joined. */
function rules(sel: string): string {
  const out: string[] = [];
  for (const m of CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1]!.split(/,(?![^(]*\))/).some((x) => x.trim() === sel)) out.push(m[2]!);
  }
  return out.join('\n');
}

describe('off toggles and text areas', () => {
  for (const [root, mark, text] of [['.switch', '.track', '.switchLabel'], ['.checkbox', '.box', '.checkText']] as const) {
    it(`${root}: the whole control does not fade, its ${mark} does`, () => {
      expect(rules(`${root}[data-disabled]`)).not.toMatch(/opacity/);
      expect(rules(`${root}[data-disabled] ${mark}`)).toMatch(/opacity:\s*var\(--ctl-off-opacity\)/);
    });
    it(`${root}: its words take the field off ink`, () => {
      expect(rules(`${root}[data-disabled] ${text}`)).toMatch(/color:\s*var\(--field-off-ink\)/);
      expect(rules(`${root}[data-disabled] ${text}`)).not.toMatch(/opacity/);
    });
  }
  it('an off text area has no resize handle, like a read-only one', () => {
    expect(rules('.textarea:is([readonly], :disabled, [data-disabled])')).toMatch(/resize:\s*none/);
  });
});

describe('an off Select', () => {
  const MORE = readFileSync(join(import.meta.dirname, 'more.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const body = (sel: string): string => [...MORE.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1]!.split(',').some((x) => x.trim() === sel)).map((m) => m[2]!).join('\n');
  it('keeps its chevron, dimmed like a disabled Combobox\'s button, so a locked picker still reads as a picker', () => {
    expect(body('.selectBtn[data-disabled] .chev')).toMatch(/opacity:\s*var\(--ctl-off-opacity\)/);
    expect(body('.selectBtn[data-disabled] .chev')).not.toMatch(/visibility/);
  });
  it('its picked value takes the box off ink', () => {
    expect(body('.selectBtn[data-disabled] .pickedVal')).toMatch(/color:\s*inherit/);
    expect(readFileSync(join(import.meta.dirname, 'fieldBox.module.css'), 'utf8')).toMatch(/\.box\[data-disabled\]\s*\{[^}]*color:\s*var\(--field-off-ink\)/);
  });
});
