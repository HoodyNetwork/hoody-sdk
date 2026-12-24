// A part's title alone asks only for the room its words need, so its buttons stay beside it on a phone ("Renewal",
// [Renew now] [...]); with a sentence under it the title box takes the panel's width and the buttons may go below.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import lay from '../Layouts.module.css';
import { SubSection } from './Section';

const actions = { secondary: [{ id: 'renew', label: 'Renew now', onPress: () => {} }] } as const;

async function titleBox(description?: string) {
  const ui = () => <SubSection title="Renewal" description={description} actions={actions} />;
  const router = createRouter({ routeTree: createRootRoute({ component: ui }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  return screen.getByRole('heading', { name: 'Renewal' }).closest('header')!.firstElementChild!;
}

describe('the head of a part', () => {
  it('keeps the buttons beside a title that stands alone', async () => {
    expect(lay.panelTitles).toBeTruthy();
    expect((await titleBox()).classList.contains(lay.panelTitles!)).toBe(false);
  });

  it('gives a title with a sentence the width of the panel', async () => {
    expect((await titleBox('Renews 35 days before it expires.')).classList.contains(lay.panelTitles!)).toBe(true);
  });
});
