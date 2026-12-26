// Vitest: a refusal handed on bare. A page that passes a change's outcome straight on (its code and the answer's facts,
// no sentence of its own and no `error`) still says why it was refused, in the kit's words for the code, with Details:
// in the line, in a dialog and in a typed confirm (Computers: Rename, Colour, Delete, a project's people, the exit).
// The page's own words win; an outcome that names nothing stays the bare title, never a guess ("no answer").
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import { ConfirmDialog, DangerConfirm, Dialog } from '../overlays/Dialog';
import type { OutcomeLike } from '../outcome';
import states from '../states/strings.en.json';
import { Outcome } from './Outcome';

vi.mock('../states/Toast', () => ({ showToast: () => 'k', closeToast: () => undefined }));

beforeEach(async () => {
  await new Promise((r) => setTimeout(r, 5));
  boot();
});

const noop = () => undefined;
const busy: OutcomeLike = { kind: 'failed', code: 'COMPUTER_OPERATION_IN_PROGRESS', facts: { status: 409, route: 'DELETE /computers/:id' } };
const slot = () => document.querySelector('[data-dialog-outcome]') as HTMLElement;
const details = () => screen.queryByRole('button', { name: states['err.details'] });

describe('a refusal passed on bare says why', () => {
  it('the line: the words of its code, and Details', () => {
    render(<Outcome outcome={busy} />);
    expect(screen.getByRole('alert')).toHaveTextContent(states['err.computerBusy']);
    expect(details()).not.toBeNull();
  });

  it('Dialog, ConfirmDialog and DangerConfirm: the same words under the title', () => {
    const a = render(<Dialog isOpen onOpenChange={noop} title="Colour" primaryLabel="Save" onPrimary={noop} outcome={{ kind: 'failed', code: 'COMPUTER_NAME_IN_USE', facts: { status: 409 } }} />);
    expect(slot()).toHaveTextContent(states['err.computerNameInUse']);
    a.unmount();
    const b = render(<ConfirmDialog isOpen onOpenChange={noop} title="Delete project?" onConfirm={noop} outcome={{ kind: 'failed', code: 'PROJECT_DELETION_IN_PROGRESS', facts: { status: 409 } }} />);
    expect(slot()).toHaveTextContent(states['err.projectDeleting']);
    b.unmount();
    render(<DangerConfirm isOpen onOpenChange={noop} title="Delete atlas?" confirmText="atlas" onConfirm={noop} outcome={busy} />);
    expect(slot()).toHaveTextContent(states['err.computerBusy']);
    expect(details()).not.toBeNull();
  });

  it('a code without words of its own reads by its status; a status alone is enough', () => {
    const { rerender } = render(<Outcome outcome={{ kind: 'failed', code: 'SOMETHING_NEW', facts: { status: 403 } }} />);
    expect(screen.getByRole('alert')).toHaveTextContent(states['err.forbidden']);
    rerender(<Outcome outcome={{ kind: 'failed', facts: { status: 429, retryAfter: 20 } }} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Too many requests. Try again in 20 s.');
  });

  it("refused before sending: the Hub's own reason when it has one, else only the title", () => {
    const { rerender } = render(<Outcome outcome={{ kind: 'not_sent', code: 'TOKEN_SESSION_REFUSED' }} />);
    expect(screen.getByRole('status')).toHaveTextContent(states['err.tokenSession']);
    rerender(<Outcome outcome={{ kind: 'not_sent', code: 'BUSY' }} />);
    expect(screen.getByRole('status')).toHaveTextContent(/^Nothing was sent$/);
    expect(details()).toBeNull();
  });
});

describe('what stays as it was', () => {
  it("the page's own message or detail wins, with no Details added", () => {
    const { rerender } = render(<Outcome outcome={{ ...busy, message: 'Our own words.' }} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Our own words.');
    expect(screen.getByRole('alert')).not.toHaveTextContent(states['err.computerBusy']);
    expect(details()).toBeNull();
    rerender(<Outcome outcome={busy} detail="Our own detail." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Our own detail.');
    expect(details()).toBeNull();
  });

  it('a failure that names nothing stays the bare title: never "no answer"', () => {
    const { rerender } = render(<Outcome outcome="failed" />);
    expect(screen.getByRole('alert')).toHaveTextContent(/^Didn't go through$/);
    rerender(<Outcome outcome={{ kind: 'failed', code: 'A_PAGE_WORD' }} />);
    expect(screen.getByRole('alert')).toHaveTextContent(/^Didn't go through$/);
    expect(details()).toBeNull();
  });

  it('a pending outcome never reads as refused, whatever code it carries', () => {
    render(<Outcome outcome={{ kind: 'pending', code: 'COMPUTER_OPERATION_IN_PROGRESS', facts: { status: 409 } }} onCheck={noop} />);
    expect(screen.getByRole('alert')).not.toHaveTextContent(states['err.computerBusy']);
    expect(details()).toBeNull();
  });
});
