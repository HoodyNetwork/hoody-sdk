// The Bot page itself carries the Auto-approve pill: it is in the header whatever the Bot's state, and
// pressing it while Off asks first (the fixture Bot is Off).
import { act, renderPage, screen, userEvent } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';

describe('bots: the Bot pane shows Auto-approve as a pill', () => {
  it('shows the state in the header and asks before turning it On', async () => {
    await renderPage(page, { path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
    const pill = await screen.findByRole('button', { name: strings['bot.autoApproveOff'] });
    expect(pill).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(pill);
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(strings['autoapprove.confirmTitle']);
  });

  it('a helper that has not confirmed Off reads Mixed in the header, never Off; a read without the helpers reads Unknown', async () => {
    const { queryClient } = await renderPage(page, { path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
    await screen.findByRole('button', { name: strings['bot.autoApproveOff'] });
    const q = queryClient.getQueryCache().findAll().find((x) => x.queryKey[2] === 'view' && CHIEF in ((x.state.data as Record<string, unknown> | undefined) ?? {}));
    expect(q).toBeDefined();
    const setBot = (patch: Record<string, unknown>) =>
      act(() => {
        queryClient.setQueryData(q!.queryKey, (d: Record<string, Record<string, unknown>>) => ({ ...d, [CHIEF]: { ...d[CHIEF], ...patch } }));
      });
    setBot({ yolo: false, yoloUnapplied: { pending: 1, refused: 0 } });
    expect(await screen.findByRole('button', { name: strings['bot.autoApproveMixedOff_one'].replace('{{count}}', '1') })).toHaveAttribute('aria-pressed', 'mixed');
    expect(screen.queryByRole('button', { name: strings['bot.autoApproveOff'] })).toBeNull();
    setBot({ yolo: false, yoloUnapplied: undefined });
    expect(await screen.findByRole('button', { name: strings['bot.autoApproveUnknown'] })).toBeInTheDocument();
  });
});
