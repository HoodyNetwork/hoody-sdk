// Vitest: in the browser a folder state never takes the focus on load (the terminal's copy of ./stateFocus does;
// state-focus.term.test.tsx pins that side).
import { beforeAll, describe, expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 120_000);

describe('files: folder states leave the focus alone in the browser', () => {
  it('a folder that is gone: Up one folder is offered, not focused', async () => {
    await renderPage(page, { path: '/files?a=atlas.00a1&ap=%2Fnope' });
    expect(await screen.findByText(strings['pr.gone'])).toBeInTheDocument();
    const ups = screen.getAllByRole('button', { name: strings['action.parent'] });
    expect(ups.length).toBeGreaterThan(0);
    for (const b of ups) expect(b).not.toHaveFocus();
  });

  it('a folder address that is not valid: Go to the top folder is offered, not focused', async () => {
    await renderPage(page, { path: '/files?a=atlas.00a1&ap=%2Fsrv%2F..%2F..' });
    expect(await screen.findByText(strings['path.bad'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['action.top'] })).not.toHaveFocus();
  });
});
