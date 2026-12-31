// A refusal that asks for a password or two-step sign-in has the way to Account beside it, whichever sentence says it; others have not.
import { render, screen } from '@app/testing';
import { expect, it } from 'vitest';
import { RefusalBand } from './parts/common';
import strings from './strings.en.json';

const band = (code: string, text?: string) => render(<RefusalBand onDismiss={() => undefined} refused={{ title: 'x', r: { outcome: 'failed', code }, ...(text ? { text } : {}) }} />);
const link = () => screen.queryByRole('link', { name: strings['refusal.openAccount'] });

it('no password and no two-step sign-in: Account opens from the refusal', () => {
  band('DOMAIN_TWO_FACTOR_REQUIRED');
  expect(screen.getByText(strings['refusal.DOMAIN_TWO_FACTOR_REQUIRED'])).toBeInTheDocument();
  expect(link()).toHaveAttribute('href', expect.stringContaining('/account'));
});

it('the transfer code says it in its own words, with the same link', () => {
  band('DOMAIN_TWO_FACTOR_REQUIRED', strings['code.refusal.factor']);
  expect(link()).not.toBeNull();
});

it('another refusal has no link to Account', () => {
  band('CURRENT_PASSWORD_INCORRECT');
  expect(link()).toBeNull();
});
