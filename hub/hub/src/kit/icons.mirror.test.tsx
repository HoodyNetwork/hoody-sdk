// Vitest: an icon that points along the reading direction is mirrored right to left by ONE owner, the kit Icon
// (icons.module.css `[data-icon-mirror]:dir(rtl)`). A second flip on the same glyph (a caller's own `scaleX(-1)`, or a
// caller choosing the opposite glyph by direction) would cancel it, so none may exist.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Icon } from './icons';
import { MenuSign } from './overlays/MenuSign';

const SRC = join(import.meta.dirname, '..');
const files = (ext: RegExp) => readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => ext.test(f) && !f.startsWith('term/'));

describe('icon mirroring has one owner', () => {
  it('the kit Icon marks the directional glyphs, and no other', () => {
    for (const name of ['chevron-right', 'chevron-left', 'arrow-left', 'arrow-right', 'send', 'reply', 'reply-all', 'forward'] as const) {
      const { container, unmount } = render(<Icon name={name} />);
      expect(container.querySelector('svg'), name).toHaveAttribute('data-icon-mirror');
      unmount();
    }
    for (const name of ['chevron-down', 'chevron-up', 'lock', 'check', 'inbox', 'paperclip', 'mail'] as const) {
      const { container, unmount } = render(<Icon name={name} />);
      expect(container.querySelector('svg'), name).not.toHaveAttribute('data-icon-mirror');
      unmount();
    }
  });

  it('the arrows of a menu turn by the same rule; its other signs do not', () => {
    for (const [icon, turns] of [['arrow-left', true], ['arrow-right', true], ['reply', true], ['send', true], ['copy', false], ['external', false], ['arrow-up', false]] as const) {
      const { container, unmount } = render(<MenuSign icon={icon} />);
      expect(container.querySelector('svg')!.hasAttribute('data-icon-mirror'), icon).toBe(turns);
      unmount();
    }
  });

  it('a button\'s end glyph turns by its own rule', () => {
    const css = readFileSync(join(SRC, 'kit/icons.module.css'), 'utf8');
    expect(css).toMatch(/\.px\[data-px-mirror\]:dir\(rtl\)\s*\{\s*transform:\s*scaleX\(-1\);\s*\}/);
  });

  it('the one rule is in icons.module.css, written with `scale` so a caller may still turn the glyph', () => {
    const css = readFileSync(join(SRC, 'kit/icons.module.css'), 'utf8');
    expect(css).toMatch(/\.icon\[data-icon-mirror\]:dir\(rtl\)\s*\{\s*scale:\s*-1 1;\s*\}/);
  });

  it('keeps icon mirroring in the icon stylesheet and limits other flips to frame and brand art', () => {
    // CardEdge mirrors its own corner drawing (no Icon inside); icons.module.css holds the rule above and the pixel marks'.
    const allowed = new Set(['kit/icons.module.css', 'kit/layouts/CardEdge.module.css']);
    // These selectors target a standalone SVG or flip a frame and restore its content together.
    const art = new Set([
      'ask/Ask.module.css: .promptFrame:dir(rtl), .prompts:dir(rtl) > *',
      'kit/agent/LiveMark.module.css: .mark:dir(rtl) > .track',
      // A drawing that reads from here to there; one with the Bot in it never turns (Drawing.test.tsx).
      'kit/drawings/Drawing.module.css: .drawing[data-drawing-mirror]:dir(rtl)',
      // The clock and the prompt in it turn back in their own place: they read the same in every language.
      'kit/drawings/Drawing.module.css: .drawing[data-drawing-mirror]:dir(rtl) .keep',
      // A window's planet: a picture alone, its ring closes before the close control on either side (WindowScene.tsx).
      'kit/overlays/WindowScene.module.css: .planet:dir(rtl)',
      // The same planet in the head of a person's menu: its cut edge stays at the end of the head, its fade beside the name (GroupMenu.tsx).
      'kit/person/GroupMenu.module.css: .planet:dir(rtl)',
      // And where a live picture has not come yet: the planet alone, no Icon and no word on it (LiveView.tsx).
      'kit/live/live.module.css: .land:dir(rtl)',
      // And in the head of the filter window: its ring ends beside the controls at the end of the head, the sign stands on it (FilterWindow.tsx).
      'kit/data/FilterWindow.module.css: .planet:dir(rtl)',
      // The head of the way a file goes, and of a tunnel's way: drawings of their own, no Icon (Flow.tsx, Groups.tsx).
      "pages/files/flow/flow.module.css: [dir='rtl'] .head",
      'pages/tunnels/parts/Tunnels.module.css: .arrow:dir(rtl)',
      // A chart's lines, bars and dots, which run from the reading start; no Icon and no word is in the drawing (Chart.tsx).
      'kit/widgets/Chart.module.css: .draw:dir(rtl)',
      // The wallet's line over the next days: steps and one point; its words and dates stand outside it (AccountSummary.tsx).
      'pages/billing/parts/Statement.module.css: .chart:dir(rtl)',
      'pages/ai/new/NewChat.module.css: .suggestions > li:dir(rtl), .sug:dir(rtl), .sugDaily:dir(rtl)',
      // The mark of the Bot a chat belongs to: the same drawing as the Bots page's below, no Icon (ChatBot.tsx).
      'pages/ai/parts/Conversation.module.css: .botMark:dir(rtl)',
      'pages/billing/parts/Funds.module.css: .plateFrame:dir(rtl) > svg',
      'pages/bots/parts/pane.module.css: .botMark:dir(rtl)',
    ]);
    const flips: string[] = [];
    for (const f of files(/\.css$/)) {
      if (allowed.has(f)) continue;
      const css = readFileSync(join(SRC, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const rule of css.match(/[^{}]*\{[^{}]*\}/g) ?? []) {
        if (/rtl/.test(rule) && /scaleX\(\s*-1\s*\)|(^|[\s;{])scale:\s*-1/.test(rule)) {
          const key = f + ': ' + rule.split('{')[0]!.trim().replace(/\s+/g, ' ');
          if (!art.has(key)) flips.push(key);
        }
      }
    }
    expect(flips).toEqual([]);
  });

  it('no component picks the opposite chevron or arrow by direction', () => {
    const picks: string[] = [];
    const byDirection = /(rtl|dir\b[^\n?]{0,40})[^\n]{0,60}\?\s*\(?'(chevron|arrow)-(left|right)'/;
    for (const f of files(/\.tsx$/)) {
      if (/\.(test|spec|term)\.tsx$/.test(f) || f === 'kit/controls/Tabs.tsx') continue;
      readFileSync(join(SRC, f), 'utf8').split('\n').forEach((line, i) => { if (byDirection.test(line)) picks.push(`${f}:${i + 1}`); });
    }
    // Tabs is the one place that does: its menu's "Move left" must be DRAWN pointing left, so right to left it takes the
    // glyph the Icon will mirror into that (Tabs.edit.test.tsx pins both directions).
    expect(picks).toEqual([]);
    expect(byDirection.test("icon={rail === (document.documentElement.dir === 'rtl') ? 'chevron-left' : 'chevron-right'}")).toBe(true);
  });
});
