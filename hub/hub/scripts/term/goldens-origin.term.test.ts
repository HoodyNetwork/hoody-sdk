// The `-no-origin` case (goldens.ts handoffShown): a frame counts as showing a hand-off's link form when the fixture web
// origin is on it anywhere but the sidebar's own address row (the web Hub's address the shell draws on every frame with
// a sidebar, src/term/shell/Sidebar.tsx). Without that exclusion every page's first case would take the `-no-origin`
// slot and the hand-off case that needs it would lose its path-form golden.
import { expect, test } from 'bun:test';
import { handoffShown } from './goldens';
import { FIXTURE_WEB_ORIGIN } from './fixture-origin';

const host = new URL(FIXTURE_WEB_ORIGIN).host;

test('the sidebar address row alone is not a hand-off', () => {
  expect(handoffShown(` ▐━┓ HOODY HUB\n Support               │  page\n${host}       │  page text`)).toBe(false);
  expect(handoffShown(`${host}/auth/home│ page`)).toBe(false);
});

test('the origin in the page, the top bar or beside the sidebar row is a hand-off', () => {
  expect(handoffShown(`x\n                       │  Open ${FIXTURE_WEB_ORIGIN}/auth/home#/billing`)).toBe(true);
  expect(handoffShown(`${host}       │  Open ${host}/auth/home`)).toBe(true);
  expect(handoffShown(`  ${host}/auth/home`)).toBe(true);
  expect(handoffShown('no origin here')).toBe(false);
});
