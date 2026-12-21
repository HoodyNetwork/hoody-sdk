// Vitest: the Documents shots whose state shows only after an action carry the steps that perform it, and wait for the
// words the view really draws (so a renamed string or a dropped step fails here, not as a silent shot of the plain view).
import { describe, expect, it } from 'vitest';
import shots from './shots';
import s from './strings.en.json';

type Step = { click?: string; fill?: string; text?: string; waitFor?: string };
const shot = (name: string) => (shots as Array<{ name: string; act?: Step[] }>).find((x) => x.name === name);
const waited = (steps: Step[] | undefined) => (steps ?? []).filter((x) => x.waitFor).map((x) => x.waitFor!.replace(/^text=/, ''));

describe('Documents shots that need an action', () => {
  it('documents-conflict edits, saves, and waits for the conflict words', () => {
    const act = shot('documents-conflict')?.act;
    expect(act?.some((x) => x.click?.includes(`"${s['doc.profile.edit']}"`))).toBe(true);
    expect(act?.some((x) => x.fill && x.text)).toBe(true);
    expect(act?.some((x) => x.click?.includes(`"${s['doc.edit.save']}"`))).toBe(true);
    const w = waited(act);
    expect(w).toHaveLength(1);
    expect(s['doc.conflict.text'].startsWith(w[0]!)).toBe(true);
  });

  it('documents-pdf-unavailable presses Download and waits for the unavailable words', () => {
    const act = shot('documents-pdf-unavailable')?.act;
    expect(act?.some((x) => x.click?.includes(`"${s['doc.download']}"`))).toBe(true);
    const w = waited(act);
    expect(w).toHaveLength(1);
    expect(s['doc.pdf.unavailable'].startsWith(w[0]!)).toBe(true);
  });
});
