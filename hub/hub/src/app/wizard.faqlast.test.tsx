// The questions of a page that asks for something step by step stand behind the "?" of its head, as on every other page: never
// between a step and its buttons, and never under them. Each page that draws a WizardPage is listed (the source scan fails on a
// new one that is not), rendered, and its questions opened. New realm is a window over the list of realms: the list keeps its "?".
import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import { openQuestions } from '@kit/layouts/faq.testkit';
import realmsPage from '../pages/realms/page';
import scriptsPage from '../pages/scripts/page';
import scriptStrings from '../pages/scripts/strings.en.json';
import { clearDrafts } from '../pages/scripts/new/draft';
import { mintDraft } from '../pages/scripts/new/Flow';
import * as fx from '../pages/scripts/new/flowfix';

const SRC = join(import.meta.dirname, '..');
const WAIT = { timeout: 14000 };

/** The page files that draw a kit WizardPage. */
const WIZARD_FILES = ['pages/scripts/new/Flow.tsx'];

/** The page has one "?", in its head and before `main`; it opens the questions; none is drawn on the page itself. */
function questionsInHead(main: Element | null) {
  const signs = document.querySelectorAll('[data-faq-folded]');
  expect(signs).toHaveLength(1);
  if (main) expect(signs[0]!.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING, 'the "?" comes before the step').not.toBe(0);
  expect(document.querySelector('[data-hub-overlay="questions"]')).toBeNull();
  const panel = openQuestions();
  expect(panel.querySelectorAll('button, a').length).toBeGreaterThan(3);
}

beforeEach(() => {
  clearDrafts();
  mintDraft('bbbbbbbbbb');
  fx.shown.id = fx.ATLAS;
});

describe('wizard pages: the questions stand behind the "?" of the head', () => {
  it('every page that draws a WizardPage is checked here', () => {
    const found = readdirSync(join(SRC, 'pages'), { recursive: true, encoding: 'utf8' })
      .map((f) => `pages/${f.split(sep).join('/')}`)
      .filter((f) => /\.tsx$/.test(f) && !/\.(test|spec)\.tsx$/.test(f))
      .filter((f) => /<WizardPage\b/.test(readFileSync(join(SRC, f), 'utf8')))
      .sort();
    expect(found).toEqual([...WIZARD_FILES].sort());
    // Each passes its questions and its buttons to the WizardPage (the kit orders them), never a Faq of its own.
    for (const f of WIZARD_FILES) {
      const src = readFileSync(join(SRC, f), 'utf8');
      expect(src, f).toMatch(/\bfaq=\{/);
      expect(src, f).toMatch(/\bfooter=\{/);
      expect(src, f).not.toMatch(/<Faq\b/);
    }
  });

  it('New realm: the list under the window keeps its questions', async () => {
    await renderPage(realmsPage, { path: '/realms' });
    await screen.findByRole('heading', { level: 1 }, WAIT);
    questionsInHead(null);
  });

  it('New script: they stand before the step and its Continue', async () => {
    await renderPage(scriptsPage, { state: 'many', path: '/scripts/new/bbbbbbbbbb' });
    questionsInHead(await screen.findByRole('button', { name: scriptStrings['flow.continue'] }, WAIT));
  });
});
