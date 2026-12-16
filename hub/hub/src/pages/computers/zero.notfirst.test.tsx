// Vitest: the Computers zero state never calls the next computer the first one. An account that sees "No computers
// here yet" has usually had one already (its free server came with its first computer; a rental ended; it deleted
// them), so the body and the button say "a computer", which is right for a new paid account too.
import { describe, expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const T = 20000;

describe('computers zero state: no "first computer"', () => {
  it('the words', () => {
    expect(strings['zero.empty.create']).toBe('Get a computer');
    expect(strings['zero.empty.body']).toBe('Get a computer to begin.');
    expect(strings['zero.empty.create']).toBe(strings['action.get']);
  });

  it('an account back with a live paid plan and no computer is offered "Get a computer"', async () => {
    await renderPage(page, { path: '/computers', state: 'paidOnlyExpired' });
    // The page header shows a button with the same words while the list loads: wait for the zero state itself.
    expect(await screen.findByText('No computers here yet', undefined, { timeout: T })).toBeInTheDocument();
    expect(screen.getByText('Get a computer to begin.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Get a computer' })).toBeInTheDocument();
    expect(screen.queryByText(/first computer/i)).toBeNull();
  }, 60000);
});
