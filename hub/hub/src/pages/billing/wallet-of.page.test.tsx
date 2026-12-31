// Vitest: an address that names one of the account's servers opens it in Wallet & usage (links.walletOf); one the account
// does not have shows the Wallet as without it; pressing another server takes over.
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { describe, expect, it } from 'vitest';
import { links } from './links';
import page from './page';

const T = { timeout: 20000 };
const FALCON = 'a1b2c3d4e5f60718293a4b03';
const machine = (name: string) => screen.findByRole('button', { name }, T);
const open = async (name: string) => waitFor(async () => expect(await machine(name)).toHaveAttribute('aria-expanded', 'true'), T);

describe('links.walletOf', { timeout: 60000 }, () => {
  it('opens the server it names, and only that one', async () => {
    await renderPage(page, { state: 'many', path: links.walletOf(FALCON) });
    await open('Calm Falcon');
    expect(await machine('Tokyo Workshop')).toHaveAttribute('aria-expanded', 'false');
  });

  it('a server the account does not have: the Wallet as it opens without one', async () => {
    await renderPage(page, { state: 'many', path: links.walletOf('f'.repeat(24)) });
    for (const name of ['Tokyo Workshop', 'Calm Falcon', 'Swift Otter']) expect(await machine(name)).toHaveAttribute('aria-expanded', 'false');
  });

  it('pressing another server opens that one instead', async () => {
    await renderPage(page, { state: 'many', path: links.walletOf(FALCON) });
    await open('Calm Falcon');
    await userEvent.click(await machine('Swift Otter'));
    await open('Swift Otter');
    expect(await machine('Calm Falcon')).toHaveAttribute('aria-expanded', 'false');
  });
});
