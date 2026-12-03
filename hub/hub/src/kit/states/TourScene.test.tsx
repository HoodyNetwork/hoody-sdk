// Vitest: the setup tour's scenes (TourScene). Each topic that names a scene has its own on the picture's computer, one at
// a time and hidden from assistive tech; the scene moves only while the topic plays, and the frame drawn without motion is
// the end of the action (what a still or paused tour shows). The stylesheet: every animation sits behind the playing
// stage, moves only transform and opacity, and is stopped under reduced motion and Performance mode.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import { PERF_ATTR } from '../perf';
import { LoadScreen, type LoadStage, type LoadTourProps } from './LoadScreen';
import { TOUR_TOPIC_MS, type LoadTopic } from './LoadTour';
import { SCENE_GLYPHS, TOUR_SCENES, TourScene, type TourSceneId } from './TourScene';
import s from './TourScene.module.css';

const css = readFileSync(join(__dirname, 'TourScene.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const tsx = readFileSync(join(__dirname, 'TourScene.tsx'), 'utf8');
const tourCss = readFileSync(join(__dirname, 'LoadTour.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const iconsSrc = readFileSync(join(__dirname, '..', 'icons.tsx'), 'utf8');

const stages = (...states: LoadStage['state'][]): LoadStage[] => states.map((state, i) => ({ id: `s${i}`, label: `Step ${i + 1}`, state }));
const TOPICS: LoadTopic[] = TOUR_SCENES.map((id) => ({ id, icon: 'computer', title: `Topic ${id}`, body: `Body ${id}.`, chips: [{ label: `Chip ${id}` }], scene: id }));
const tourProps = (over: Partial<LoadTourProps> = {}): LoadTourProps => ({ hero: 'Your own computers.', play: 'setup', topics: TOPICS, tile: { example: 'Example computer' }, playLabel: 'Play', pauseLabel: 'Pause', ...over });
const drawTour = (over: Partial<LoadTourProps> = {}) =>
  render(<LoadScreen title="Getting started" status="Working on it." stages={stages('done', 'now', 'next', 'next')} stagesLabel="Setup steps" itemsLabel="What you can do" tour={tourProps(over)} />);
const scenes = () => [...document.querySelectorAll('[data-tour-scene]')];
const playing = () => document.querySelector('[data-tour-stage]')?.getAttribute('data-tour-playing');
const tab = (id: string) => screen.getAllByRole('tab').find((x) => x.getAttribute('data-topic') === id)!;
/** A stylesheet class as rendered (CSS modules hash it). */
const cls = (name: string) => (s as Record<string, string>)[name] ?? name;

/** The classes that carry motion: every rule outside @keyframes with an animation of its own (not `none`). */
function animatedRules(): { selector: string; body: string }[] {
  const flat = css.replace(/@keyframes\s+[\w-]+\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
  const out: { selector: string; body: string }[] = [];
  for (const m of flat.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) {
    const body = m[2] as string;
    if (/(^|[;\s])animation(-name)?\s*:/.test(body) && !/animation\s*:\s*none/.test(body)) out.push({ selector: (m[1] as string).trim(), body });
  }
  return out;
}
const keyframes = (): Record<string, string> =>
  Object.fromEntries([...css.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*[^{}]*)\}/g)].map((m) => [m[1] as string, m[2] as string]));

beforeEach(() => {
  boot();
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  document.documentElement.removeAttribute(PERF_ATTR);
});

describe('TourScene: one scene per topic', () => {
  it('every topic renders its own scene on the computer tile, and only the topic shown has one', () => {
    drawTour();
    for (const id of TOUR_SCENES) {
      fireEvent.click(tab(id));
      const shown = scenes();
      expect(shown).toHaveLength(1);
      expect(shown[0]!.getAttribute('data-tour-scene')).toBe(id);
      expect(shown[0]!.closest('[data-wire-to]')).toBeTruthy();
    }
  });

  it('the tour moving on by itself brings the next topic\'s scene', () => {
    drawTour();
    expect(scenes()[0]!.getAttribute('data-tour-scene')).toBe('computers');
    act(() => void vi.advanceTimersByTime(TOUR_TOPIC_MS));
    expect(scenes().map((x) => x.getAttribute('data-tour-scene'))).toEqual(['programs']);
  });

  it('a topic with no scene keeps the computer icon on its tile; the next topic with one draws its scene again', () => {
    const { scene, ...plain } = TOPICS[1]!;
    void scene;
    drawTour({ topics: [TOPICS[0]!, { ...plain, id: 'plain' }, TOPICS[2]!] });
    const tile = () => document.querySelector('[data-tour-stage] [data-wire-to]')!;
    expect(scenes().map((x) => x.getAttribute('data-tour-scene'))).toEqual(['computers']);
    fireEvent.click(tab('plain'));
    expect(scenes()).toHaveLength(0);
    // The kit's own computer icon (its 24-grid drawing), not an empty tile.
    expect(tile().querySelector('svg[viewBox="0 0 24 24"] path')?.getAttribute('d')).toBe(SCENE_GLYPHS.computer);
    fireEvent.click(tab('files'));
    expect(scenes().map((x) => x.getAttribute('data-tour-scene'))).toEqual(['files']);
  });

  it('the icons a scene draws are the kit\'s own drawings (icons.tsx), not lookalikes', () => {
    for (const [name, d] of Object.entries(SCENE_GLYPHS)) expect(iconsSrc, name).toContain(`  ${/^[a-z]+$/.test(name) ? name : `'${name}'`}: <path d="${d}" />,`);
  });

  it('each scene acts in steps: at least three moving parts, every one a class the stylesheet animates', () => {
    const moving = new Set(animatedRules().flatMap((r) => [...r.selector.matchAll(/\.([a-zA-Z0-9]+)/g)].map((m) => m[1] as string)));
    for (const id of TOUR_SCENES) {
      const view = render(<TourScene scene={id} />);
      const parts = [...view.container.querySelectorAll('[class]')].filter((el) => [...moving].some((m) => el.classList.contains(cls(m))));
      expect(parts.length, id).toBeGreaterThanOrEqual(3);
      view.unmount();
    }
  });
});

describe('TourScene: decoration', () => {
  it.each(TOUR_SCENES)('%s is hidden from assistive tech, cannot take focus and says no words', (id: TourSceneId) => {
    const { container } = render(<TourScene scene={id} />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('focusable')).toBe('false');
    expect(svg.textContent).toBe('');
    expect(container.querySelectorAll('text, title, desc, a, [tabindex]').length).toBe(0);
  });

  it('on the stage the scene sits inside the picture\'s hidden part', () => {
    drawTour();
    // The picture around the scene is hidden too, not only the scene's own svg.
    expect(scenes()[0]!.parentElement!.closest('[aria-hidden="true"]')).toBeTruthy();
  });
});

describe('TourScene: it moves only while the topic plays; still and paused show the end frame', () => {
  it('playing, the stage says so; Pause stops the scene and keeps it drawn', () => {
    drawTour();
    expect(playing()).toBe('on');
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(playing()).toBe('off');
    expect(scenes()).toHaveLength(1);
  });

  it('Pause stops the packets on the stage\'s wires with the scene; Play starts them again', () => {
    const box = (l: number, t: number, w: number, h: number) => ({ left: l, top: t, right: l + w, bottom: t + h, width: w, height: h, x: l, y: t, toJSON: () => ({}) }) as DOMRect;
    const spy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this.hasAttribute('data-wire-to')) return box(400, 150, 128, 128);
      if (this.hasAttribute('data-wire-from')) return box(0, 100, 200, 40);
      return box(0, 0, 1000, 600);
    });
    try {
      drawTour();
      const packets = () => document.querySelectorAll('[data-tour-stage] [data-tour-packet]').length;
      expect(packets()).toBeGreaterThan(0);
      fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
      expect(packets()).toBe(0);
      fireEvent.click(screen.getByRole('button', { name: 'Play' }));
      expect(packets()).toBeGreaterThan(0);
    } finally {
      spy.mockRestore();
    }
  });

  it('still (Performance mode): the stage never plays and every topic still draws its scene', () => {
    document.documentElement.setAttribute(PERF_ATTR, 'on');
    drawTour();
    for (const id of TOUR_SCENES) {
      fireEvent.click(tab(id));
      expect(playing()).toBe('off');
      expect(scenes().map((x) => x.getAttribute('data-tour-scene'))).toEqual([id]);
    }
  });

  it('ready (a computer that runs) does not play until Play: the scene is its end frame', () => {
    drawTour({ play: 'ready' });
    expect(playing()).toBe('off');
    expect(scenes()).toHaveLength(1);
  });

  it('CSS: the frame without motion is the end of the action (no rule outside the motion hides, moves or shrinks a part)', () => {
    // One exception, by name: a part that leaves during the action (.outgoing) is gone at its end.
    // The one leaving part is drawn gone at its end, by this exact rule.
    expect(css).toMatch(/\n\.outgoing \{\s*opacity: 0;\s*\}/);
    const outside = css.replace(/@keyframes\s+[\w-]+\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '').replace(/\.outgoing \{\s*opacity: 0;\s*\}/, '');
    expect(outside).not.toMatch(/(^|[;{\s])opacity\s*:/);
    // Nothing else may hide the scene or a part of it.
    expect(outside).not.toMatch(/(^|[;{\s])(visibility|clip-path|clip|mask[\w-]*|filter)\s*:/);
    expect(outside).not.toMatch(/(^|[;{\s])display\s*:\s*none/);
    expect(outside).not.toMatch(/(^|[;{\s])transform\s*:/);
    expect(outside).not.toMatch(/(^|[;{\s])(scale|translate|rotate)\s*:/);
    // Every keyframe that brings a part in reaches the part's own frame (shown, untransformed) and holds it.
    const frames = keyframes();
    const entering = Object.entries(frames).filter(([name]) => /-(in|type|grow)-\d$/.test(name));
    expect(entering.length).toBeGreaterThanOrEqual(8);
    for (const [name, body] of entering) expect(body, name).toMatch(/\d+%,\s*90% \{\s*opacity: 1;\s*transform: none;\s*\}/);
    // A press ends where the button stands; a leaving part ends gone (as .outgoing draws it); the clock stops at its time.
    for (const [name, body] of Object.entries(frames).filter(([n]) => /-press-\d$/.test(n))) expect(body, name).toMatch(/,\s*100% \{\s*transform: none;\s*\}\s*$/);
    // A leaving part is gone from its step through the hold (to 90 %): either it stays gone, or it comes back during the
    // loop's closing fade, as it stood at the loop's start.
    for (const [name, body] of Object.entries(frames).filter(([n]) => /-out-\d$/.test(n))) {
      expect(body, name).toMatch(/\d+%,\s*(90|100)% \{\s*opacity: 0;\s*\}/);
      expect(body, name).toMatch(/(,\s*100% \{\s*opacity: 0;\s*\}|90% \{\s*opacity: 0;\s*\}\s*97%,\s*100% \{\s*opacity: 1;\s*\})\s*$/);
    }
    expect(frames['tour-scene-tick']).toMatch(/61%,\s*100% \{\s*transform: rotate\(360deg\);\s*\}/);
    // Every part that leaves is drawn with .outgoing and animated by an out keyframe, in every scene as rendered.
    let leaving = 0;
    for (const id of TOUR_SCENES) {
      const view = render(<TourScene scene={id} />);
      for (const el of view.container.querySelectorAll(`.${cls('outgoing')}`)) {
        leaving++;
        expect([3, 4, 5].some((n) => el.classList.contains(cls(`out${n}`))), `${id}: ${el.outerHTML}`).toBe(true);
      }
      view.unmount();
    }
    expect(leaving).toBeGreaterThanOrEqual(3);
  });
});

/** The step (1 to 5) at which an element is first seen: the latest step of it and the parts around it (a part shows
 *  only once everything it sits in has come in); 0 when it is drawn from the start. */
function stepOf(el: Element): number {
  let step = 0;
  for (let x: Element | null = el; x && x.tagName.toLowerCase() !== 'html'; x = x.parentElement) {
    for (const kind of ['in', 'type', 'grow'] as const)
      for (let n = 1; n <= 5; n++)
        if (x.classList.contains(cls(`${kind}${n}`))) {
          expectBeat(kind, n);
          step = Math.max(step, n);
        }
  }
  return step;
}

/** The loop's beats: step n starts at this % of the loop. */
const BEAT_AT = [5, 19, 33, 47, 61];
/** The class of step `n` really is that step on the stylesheet: its rule plays `tour-scene-<kind>-<n>`, and that keyframe
 *  keeps the part out (hidden, not yet typed, or still there for a leaving part) until the step's own % of the loop. */
function expectBeat(kind: 'in' | 'type' | 'grow' | 'out', n: number) {
  const name = `tour-scene-${kind}-${n}`;
  const rule = animatedRules().find((r) => r.selector === `[data-tour-playing=on] .${kind}${n}`);
  expect(rule?.body, `.${kind}${n}`).toMatch(new RegExp(`animation: ${name} var\\(--scene-loop\\) `));
  const first = { in: 'opacity: 0;', type: 'transform: scaleX\\(0\\);', grow: 'transform: scaleX\\(0\\);', out: 'opacity: 1;' }[kind];
  expect(keyframes()[name], name).toMatch(new RegExp(`^\\s*0%,\\s*${BEAT_AT[n - 1]}% \\{\\s*${first}`));
}
const gone = (el: Element): boolean => !!el.closest(`.${cls('outgoing')}`);
const box = (el: Element) => ({ x: Number(el.getAttribute('x')), y: Number(el.getAttribute('y')), w: Number(el.getAttribute('width')) });
const one = (root: ParentNode, sel: string): Element => {
  const found = root.querySelectorAll(sel);
  expect(found.length, sel).toBe(1);
  return found[0]!;
};
const glyphIn = (root: ParentNode, name: keyof typeof SCENE_GLYPHS): Element => {
  const found = [...root.querySelectorAll('path')].filter((p) => p.getAttribute('d') === SCENE_GLYPHS[name]);
  expect(found.length, name).toBe(1);
  return found[0]!;
};

/** A rewritten line: the old text leaves at the step the new one is typed over it, at the same place, on a lit strip
 *  that comes with it; the end frame keeps the new line and the strip, and the old text is gone. */
function expectRewritten(edit: Element, step: number) {
  const neu = one(edit, '[data-act=edit-new]');
  const mark = one(edit, '[data-act=edit-mark]');
  const old = one(edit, `.${cls('outgoing')}`);
  expect(stepOf(neu)).toBe(step);
  expect(stepOf(mark)).toBe(step);
  expect(neu.classList.contains(cls(`type${step}`))).toBe(true);
  expect(old.classList.contains(cls(`out${step}`))).toBe(true);
  expectBeat('out', step);
  expect(box(old).x).toBe(box(neu).x);
  expect(box(old).y).toBe(box(neu).y);
  expect(box(old).w).toBeLessThan(box(neu).w);
  // The end frame (no motion) is the edited result.
  expect(gone(old)).toBe(true);
  expect(gone(neu)).toBe(false);
  expect(gone(mark)).toBe(false);
}

describe('TourScene: Files and Agent act out their sentence one step at a time', () => {
  it('Files: a file arrives, one is selected and opens in an editor, a line of it is rewritten with the pen, then the edited file is downloaded', () => {
    const { container } = render(<TourScene scene="files" />);
    const upload = glyphIn(container, 'upload');
    const select = one(container, '[data-act=select]');
    const editor = one(container, '[data-act=editor]');
    const edit = one(editor, '[data-act=edit]');
    const pen = glyphIn(container, 'pen');
    const download = glyphIn(container, 'download');
    expect([upload, select, editor].map(stepOf)).toEqual([1, 2, 3]);
    // The line is edited in the open editor, after it opened; its old text shows only with the editor.
    expectRewritten(edit, 4);
    expect(stepOf(one(edit, `.${cls('outgoing')}`))).toBe(3);
    expect(stepOf(pen)).toBe(4);
    // What goes out is the file in the editor (its download sits on the editor), last.
    expect(stepOf(download)).toBe(5);
    expect(download.closest('[data-act=download]')).toBeTruthy();
    // The whole icon sits in the editor's header: inside its frame, above the line under the header.
    const frame = box(one(editor, `rect.${cls('line')}`));
    const rule = /^M([\d.]+) ([\d.]+)h([\d.]+)$/.exec(one(editor, `path.${cls('line')}`).getAttribute('d') ?? '');
    expect(rule, 'the header line').toBeTruthy();
    const headerBottom = Number(rule![2]);
    const icon = download.closest('svg')!;
    const at = { ...box(icon), h: Number(icon.getAttribute('height')) };
    expect(at.x).toBeGreaterThanOrEqual(frame.x);
    expect(at.x + at.w).toBeLessThanOrEqual(frame.x + frame.w);
    expect(at.y).toBeGreaterThanOrEqual(frame.y);
    expect(at.y + at.h).toBeLessThanOrEqual(headerBottom);
    // It comes in where it stands (no slide across the editor's border).
    expect(download.closest(`.${cls('pop')}`)).toBeTruthy();
    // Still: the selection, the open editor, the rewritten line, the pen and the download all stand.
    for (const el of [select, editor, pen, download]) expect(gone(el)).toBe(false);
  });

  it('Agent: asked, it answers, then on the computer a line of a file is rewritten, then a command runs, then the check comes back', () => {
    const { container } = render(<TourScene scene="agent" />);
    const file = one(container, '[data-act=file]');
    const terminal = one(container, '[data-act=terminal]');
    const command = one(terminal, '[data-act=command]');
    const check = one(terminal, '[data-act=check]');
    // The file and the terminal are on the computer from the start: the agent works on what is there.
    expect(stepOf(file)).toBe(0);
    expect(stepOf(terminal)).toBe(0);
    expect(stepOf(glyphIn(container, 'sparkle'))).toBe(2);
    // One thing at a time, in order: the file changes, the command is typed, the check comes back.
    expectRewritten(one(file, '[data-act=edit]'), 3);
    expect(command.classList.contains(cls('type4'))).toBe(true);
    expect(stepOf(command)).toBe(4);
    expect(stepOf(check)).toBe(5);
    // What comes back at step five is the check itself (a tick), with the command's output beside it.
    expect([...check.querySelectorAll('path')].map((p) => p.getAttribute('d'))).toEqual([expect.stringMatching(/^M[\d.]+ [\d.]+l2 2 4-4$/)]);
    expect(gone(command)).toBe(false);
    expect(gone(check)).toBe(false);
  });
});

describe('TourScene: the stylesheet keeps the motion rules', () => {
  it('every animation runs only on a playing stage where motion is welcome, on the scene loop', () => {
    const rules = animatedRules();
    expect(rules.length).toBeGreaterThanOrEqual(10);
    const gate = css.indexOf('@media (prefers-reduced-motion: no-preference) {');
    expect(gate).toBeGreaterThan(0);
    // The block's own closing brace, by counting.
    let depth = 0;
    let gateEnd = -1;
    for (let i = css.indexOf('{', gate); i < css.length; i++) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}' && --depth === 0) {
        gateEnd = i;
        break;
      }
    }
    expect(gateEnd).toBeGreaterThan(gate);
    for (const r of rules) {
      const at = css.indexOf(r.selector);
      expect(at > gate && at < gateEnd, r.selector).toBe(true);
      for (const sel of r.selector.split(',')) expect(sel.trim(), r.selector).toMatch(/^\[data-tour-playing=on\] \.[a-zA-Z0-9]+$/);
      expect(r.body, r.selector).toMatch(/animation: tour-scene-[\w-]+ var\(--scene-loop\) /);
      expect(r.body).toMatch(/infinite;/);
    }
    // The loop comes from the kit's motion token (it falls to 0 under reduced motion and Performance mode).
    expect(css).toMatch(/--scene-loop: calc\(3 \* var\(--dur-loop\)\);/);
  });

  it('keyframes move transform and opacity only (no layout)', () => {
    for (const [name, body] of Object.entries(keyframes())) {
      const props = [...body.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
      for (const p of props) expect(['opacity', 'transform', 'animation-timing-function'], `${name}: ${p}`).toContain(p);
    }
  });

  it('a paused stage stops the tile\'s running stripes too (the card\'s stripes are outside the stage and go on)', () => {
    expect(tourCss).toMatch(/\[data-tour-playing=off\] \.runningStripe::before \{\s*animation: none;\s*\}/);
  });

  it('reduced motion and Performance mode stop every scene animation, after the motion rules (same or higher weight)', () => {
    const reduceAt = css.indexOf('@media (prefers-reduced-motion: reduce)');
    const perfAt = css.indexOf(':root[data-hx-perf] .scene *');
    expect(reduceAt).toBeGreaterThan(0);
    expect(perfAt).toBeGreaterThan(0);
    expect(css.slice(reduceAt, perfAt)).toMatch(/\[data-tour-playing\] \.scene \* \{\s*animation: none;\s*\}/);
    expect(css.slice(perfAt)).toMatch(/^:root\[data-hx-perf\] \.scene \* \{\s*animation: none;\s*\}/);
    const lastMotion = Math.max(...animatedRules().map((r) => css.indexOf(r.selector)));
    expect(reduceAt).toBeGreaterThan(lastMotion);
    // `.scene *` reaches every moving part: each one is drawn inside the scene's svg (TourScene.tsx draws them all).
    for (const r of animatedRules()) for (const m of r.selector.matchAll(/\.([a-zA-Z0-9]+)/g)) expect(tsx, m[1]).toContain(`s.${m[1]}`);
  });
});
