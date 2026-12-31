// The leave toast has the one title of a missing answer; what the change was to (usePendingToast's and OutcomeSlot's
// `subject`) is its first sentence, and what Check again does follows only where that button is.
import { act, render } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import type { OutcomeLike } from '../outcome';
import strings from './forms.strings.en.json';
import { OutcomeSlot, usePendingToast } from './Outcome';

const toasts = vi.hoisted(() => [] as Array<{ title: string; body?: string; tone?: string }>);
vi.mock('../states/Toast', () => ({
  showToast: (c: { title: string; body?: string; tone?: string }) => {
    toasts.push(c);
    return 'k';
  },
  closeToast: () => undefined,
}));

beforeEach(async () => {
  await new Promise((r) => setTimeout(r, 5));
  boot();
  toasts.length = 0;
});

const PENDING: OutcomeLike = { kind: 'pending' };
const TITLE = strings['outcome.toastTitle'];
const ONLY = strings['outcome.toastOnly'];

function Hook({ subject, checks = true }: { subject?: string; checks?: boolean }) {
  usePendingToast(PENDING, checks ? () => undefined : undefined, true, null, true, subject);
  return null;
}

function Host({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(true);
  return (
    <>
      {shown && children}
      <button type="button" onClick={() => setShown(false)}>
        leave
      </button>
    </>
  );
}

async function leave(node: ReactNode): Promise<Array<[string, string | undefined]>> {
  const { getByText } = render(<Host>{node}</Host>);
  await act(async () => getByText('leave').click());
  await act(async () => {
    await new Promise((r) => setTimeout(r, 5));
  });
  return toasts.map((x) => [x.title, x.body]);
}

describe('the leave toast names its subject', () => {
  it('usePendingToast: the subject is in the first sentence', async () => {
    expect(await leave(<Hook subject="the alias of Production" />)).toEqual([[TITLE, `Your change to the alias of Production was sent, but no answer came back. ${ONLY}`]]);
  });

  it('OutcomeSlot: its subject reaches the toast', async () => {
    expect(
      await leave(
        <OutcomeSlot outcome="pending" onCheck={() => undefined} subject="the name of Build box">
          {null}
        </OutcomeSlot>,
      ),
    ).toEqual([[TITLE, `Your change to the name of Build box was sent, but no answer came back. ${ONLY}`]]);
  });

  it.each([undefined, '   '])('no subject, or one of only spaces (%j): a change without a name', async (subject) => {
    expect(await leave(<Hook {...(subject === undefined ? {} : { subject })} />)).toEqual([[TITLE, `${strings['outcome.toastBody']} ${ONLY}`]]);
  });

  it('nothing to read back: no word about Check again', async () => {
    expect(await leave(<Hook checks={false} />)).toEqual([[TITLE, strings['outcome.toastBody']]]);
  });
});
