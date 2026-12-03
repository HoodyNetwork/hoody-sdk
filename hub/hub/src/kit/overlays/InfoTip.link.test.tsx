// InfoTip's one place to go (`link`): its `onPress` runs once, right before the link is followed in this tab, by a
// click or by Enter (the browser follows a link on Enter's key down, before the link's own press fires on key up), so
// what it prepares is in place before the destination renders. A modified click on an in-Hub link (a new tab) prepares
// nothing. The link shows after the text.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { RouterProvider as AriaRouterProvider } from 'react-aria-components';
import { describe, expect, it, vi } from 'vitest';
import { InfoTip } from './InfoTip';
import strings from './InfoTip.strings.en.json';

const TEXT = 'These disks come set up as RAID 0, for their full space and speed.';
const about = (subject: string) => strings['info.about'].replace('{{subject}}', subject);

/** Inside a router, with React Aria's links going through it as the app's (app/pageRouter.tsx). */
async function mount(el: () => ReactElement) {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => <AriaRouterProvider navigate={(href) => void router.navigate({ href } as never)}>{el()}</AriaRouterProvider>,
    }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  return router;
}

async function openTip(onPress: () => void) {
  const router = await mount(() => <InfoTip text={TEXT} subject="RAID 0" link={{ href: '/support?new=1', label: 'Ask for RAID 1', onPress }} />);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: about('RAID 0') }));
  const d = await screen.findByRole('dialog', { name: about('RAID 0') });
  const link = within(d).getByRole('link', { name: 'Ask for RAID 1' });
  expect(within(d).getByText(TEXT).compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  return { router, user, link };
}

describe('InfoTip link', () => {
  it('a click runs onPress once, then the link is followed', async () => {
    const seen: string[] = [];
    const { router, user, link } = await openTip(() => seen.push(router.state.location.href));
    await user.click(link);
    await waitFor(() => expect(router.state.location.href).toBe('/support?new=1'));
    // Run before the router moved: the location it saw is the page the tip was on.
    expect(seen).toEqual(['/']);
  });

  it('Enter on the link runs onPress before the router moves', async () => {
    const seen: string[] = [];
    const { router, user, link } = await openTip(() => seen.push(router.state.location.href));
    link.focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(router.state.location.href).toBe('/support?new=1'));
    expect(seen).toEqual(['/']);
  });

  it('a click that opens a new tab prepares nothing', async () => {
    const onPress = vi.fn();
    const { link } = await openTip(onPress);
    fireEvent.click(link, { ctrlKey: true });
    fireEvent.click(link, { metaKey: true });
    fireEvent.click(link, { shiftKey: true });
    // A click beside the link, on the line that holds it, follows nothing.
    fireEvent.click(link.parentElement as HTMLElement);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('an absolute address still runs onPress (a caller closes its picker as the tab opens)', async () => {
    const onPress = vi.fn();
    await mount(() => <InfoTip text={TEXT} subject="RAID 0" link={{ href: 'https://example.com/raid', label: 'Read more', onPress }} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: about('RAID 0') }));
    const d = await screen.findByRole('dialog', { name: about('RAID 0') });
    fireEvent.click(within(d).getByRole('link', { name: 'Read more' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
