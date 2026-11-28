// Vitest: one held send's banner (AttemptBanner) names its attempt to the kit banner by the hold's incarnation. Drawn
// in place for a later incarnation of the same lock (no key from a list), an open "Stop tracking this?" closes; the
// same incarnation drawn again keeps it. The page test (stop-tracking-replaced) passes through the list's key as well.
import type { HeldAttempt } from '@core';
import { render, screen, userEvent, waitFor } from '@app/testing';
import { boot } from '@core/test/env';
import kitStates from '@kit/states/strings.en.json';
import { beforeEach, describe, expect, it } from 'vitest';
import { AttemptBanner } from './Attempt';

const held = (incarnation: string): HeldAttempt =>
  ({ id: `lock\u0000${incarnation}`, lock: 'lock', incarnation, inFlight: false, identity: {}, at: 1 }) as unknown as HeldAttempt;

beforeEach(() => { boot(); });

describe('AttemptBanner: the Stop tracking question follows its incarnation', () => {
  it('a later incarnation drawn in its place closes the open question', async () => {
    const view = render(<AttemptBanner held={held('first')} />);
    await userEvent.click(screen.getByRole('button', { name: kitStates['err.stopTracking'] }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    view.rerender(<AttemptBanner held={held('first')} />);
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    view.rerender(<AttemptBanner held={held('later')} />);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });
});
