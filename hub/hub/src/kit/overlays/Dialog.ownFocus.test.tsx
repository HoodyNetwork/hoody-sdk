// Vitest: where the focus opens. A dialog takes it to its first field; content can name another one with
// data-dialog-first around it (a search field that comes after a choice).
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { Dialog } from './Dialog';

afterEach(cleanup);
const open = (first: boolean) => render(
  <Dialog isOpen onOpenChange={() => undefined} title="Add">
    <button type="button" aria-haspopup="listbox">atlas</button>
    <div {...(first ? { 'data-dialog-first': '' } : {})}><input aria-label="Search" /></div>
  </Dialog>,
);

it('the first field takes the focus', async () => {
  open(false);
  await waitFor(() => expect(screen.getByRole('button', { name: 'atlas' })).toHaveFocus());
});
it('the field the content names takes it instead', async () => {
  open(true);
  await waitFor(() => expect(screen.getByRole('textbox', { name: 'Search' })).toHaveFocus());
});
