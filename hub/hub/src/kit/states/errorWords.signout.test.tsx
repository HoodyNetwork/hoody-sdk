// Where an error's words end with "sign in to your account instead", the shell's Sign out stands right behind them, on every surface that
// shows the kit's sentence. Everywhere else, and without a shell, it does not.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { errorInfo } from '@core';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import { Band } from './Band';
import { ErrorState, OutcomeBanner } from './States';
import strings from './strings.en.json';

const session = errorInfo({ kind: 'not_sent', notSent: true, code: 'TOKEN_SESSION_REFUSED' });
const lacks = errorInfo({ kind: 'not_sent', notSent: true, code: 'TOKEN_LACKS', perm: 'resources.bot_urls' });
const other = errorInfo({ kind: 'not_sent', notSent: true, code: 'AGENT_REALM_REQUIRED' });
const name = strings['recipe.noAccess.signOut'];
const shell = (signOut?: () => void): ShellData => ({ realms: [], realmId: 'all', computers: [], ...(signOut ? { signOut } : {}) }) as ShellData;

afterEach(cleanup);

describe('Sign out behind the words that ask for the person\'s own account', () => {
  it.each([
    ['ErrorState', <ErrorState key="e" error={session} />],
    ['ErrorState with a missing right', <ErrorState key="l" error={lacks} />],
    ['OutcomeBanner', <OutcomeBanner key="o" kind="not_sent" error={session} />],
    ['Band', <Band key="b" tone="danger" error={session} />],
  ])('%s: one button, one press', async (_, surface) => {
    const signOut = vi.fn();
    render(<ShellDataProvider value={shell(signOut)}>{surface}</ShellDataProvider>);
    await userEvent.click(screen.getByRole('button', { name }));
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('other words have none, and without a shell that signs out there is none', () => {
    const { unmount } = render(<ShellDataProvider value={shell(vi.fn())}><ErrorState error={other} /></ShellDataProvider>);
    expect(screen.queryByRole('button', { name })).toBeNull();
    unmount();
    render(<ErrorState error={session} />);
    expect(screen.getByText(strings['err.tokenSession'], { exact: false })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name })).toBeNull();
  });
});
