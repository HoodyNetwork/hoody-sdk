// Tests only: a form a search value of the address opens (`?sheet=…`, `?new=1`), or whose place it keeps (a tab, `enter`),
// asks before an address of the same page without that value (the command palette's own entry for the page) takes it away
// with what was typed. One file per page lists its forms (`pages/<page>/words-kept.test.tsx`);
// app/conformance.drawerguards.test.ts says which drawers need it.
import { describe, expect, it } from 'vitest';
import type { PageManifest } from '@kit/page';
import overlayStrings from '@kit/overlays/strings.en.json';
import { act, renderPage, screen, userEvent, waitFor, within, type RenderedPage, type RenderPageOptions } from './testing';

export const WAIT = { timeout: 15000 };
export const LONG = { timeout: 60000 };

/** How a form gets something to lose, and the proof that it still has it. */
export interface Filled {
  readonly fill: (d: HTMLElement) => Promise<void>;
  readonly holds: (d: HTMLElement) => Promise<void>;
}
export interface KeptForm extends Filled {
  readonly what: string;
  /** The address with the form open, and the same page without it. */
  readonly at: string;
  readonly without: string;
  readonly title: string | RegExp;
  /** A confirm with a field is an `alertdialog`. */
  readonly role?: FormRole;
  readonly open?: Omit<RenderPageOptions, 'path'>;
  /** A form no address opens, in a part the address keeps open: the presses that open it. */
  readonly enter?: () => Promise<void>;
}
type FormRole = 'dialog' | 'alertdialog';

/** The control called `name` pressed once it is on (`inside`: looked for there only). */
export const press = async (role: 'button' | 'menuitem' | 'radio', name: string | RegExp, inside?: HTMLElement): Promise<void> => {
  const it = () => (inside ? within(inside) : screen).findByRole(role, { name }, WAIT);
  await waitFor(async () => expect(await it()).not.toHaveAttribute('aria-disabled', 'true'), WAIT);
  await userEvent.click(await it());
};

const fieldOf = (d: HTMLElement, label: string | RegExp) => within(d).findByLabelText<HTMLInputElement>(label, { selector: 'input, textarea' }, WAIT);
/** Text typed into the field called `label` (a secret one too, which has no role): at its end, or `over` what it held. */
export const typed = (label: string | RegExp, text = 'x7', over = false): Filled => ({
  fill: async (d) => {
    await waitFor(async () => expect(await fieldOf(d, label)).toBeEnabled(), WAIT);
    if (over) await userEvent.clear(await fieldOf(d, label));
    await userEvent.type(await fieldOf(d, label), text);
  },
  holds: async (d) => expect((await fieldOf(d, label)).value).toContain(text),
});
/** The box or switch called `name` pressed, so it stands the other way than it did. */
export const pressed = (role: 'checkbox' | 'switch', name: string | RegExp): Filled => {
  let was = false;
  const boxOf = (d: HTMLElement) => within(d).findByRole<HTMLInputElement>(role, { name }, WAIT);
  return {
    fill: async (d) => {
      await waitFor(async () => expect(await boxOf(d)).toBeEnabled(), WAIT);
      was = (await boxOf(d)).checked;
      await userEvent.click(await boxOf(d));
    },
    holds: async (d) => expect((await boxOf(d)).checked).toBe(!was),
  };
};

/** user-event sends a typed field's `change` when the focus leaves it, in an act() of its own. When a question that opens
 *  during a step takes the focus, that act() would come inside the step's and take React's queue away: React's work then
 *  goes round without end (testing.kept.test.tsx). So the field is left and entered again before the step. */
const settleField = (): void => {
  const field = document.activeElement;
  if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)
    act(() => {
      field.blur();
      field.focus();
    });
};
/** A step the form may hold with its question, so its end is never waited for. */
export const step = async (r: RenderedPage, href: string): Promise<void> => {
  settleField();
  await act(async () => {
    void r.router.navigate({ href } as never);
    await new Promise((res) => setTimeout(res, 50));
  });
};
export const formOf = (title: string | RegExp, role: FormRole = 'dialog'): Promise<HTMLElement> => screen.findByRole(role, { name: title }, WAIT);
export const formGone = (title: string | RegExp, role: FormRole = 'dialog'): Promise<void> =>
  waitFor(() => expect(screen.queryByRole(role, { name: title })).toBeNull(), WAIT);
export const asks = (): Promise<HTMLElement> => screen.findByText(overlayStrings.discardAsk, undefined, WAIT);
export const asksNothing = (): void => expect(screen.queryByText(overlayStrings.discardAsk)).toBeNull();
export const answer = async (how: 'keepEditing' | 'discard'): Promise<void> => userEvent.click(await screen.findByRole('button', { name: overlayStrings[how] }, WAIT));

/** The cases every form of the page has: half filled in it asks (both answers do what they say), untouched it does not. */
export function keepsWords(page: PageManifest, forms: readonly KeptForm[]): void {
  describe.each(forms)('$what', ({ at, without, title, role, fill, holds, open, enter }) => {
    const start = async () => {
      const r = await renderPage(page, { ...open, path: at });
      await enter?.();
      return r;
    };

    it('half filled in, this page without the form: asks; Keep editing keeps it, Discard closes it', LONG, async () => {
      const r = await start();
      await fill(await formOf(title, role));
      await holds(await formOf(title, role));
      await step(r, without);
      await asks();
      await answer('keepEditing');
      await waitFor(asksNothing, WAIT);
      await holds(await formOf(title, role));
      await step(r, without);
      await asks();
      await answer('discard');
      await formGone(title, role);
      asksNothing();
    });

    it('nothing filled in: goes at once', LONG, async () => {
      const r = await start();
      await formOf(title, role);
      await step(r, without);
      await formGone(title, role);
      asksNothing();
    });
  });
}
