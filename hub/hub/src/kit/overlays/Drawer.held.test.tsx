// Vitest: a Drawer that slides away goes on showing what it showed. Its page lets go of its computer, its model and its
// form with the close, and nothing of that is drawn on the way out.
import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { Button } from '../controls/Button';
import { Drawer } from './Overlays';

const proto = Element.prototype as { getAnimations?: unknown };
const had = proto.getAnimations;
afterEach(() => { if (had === undefined) delete proto.getAnimations; else proto.getAnimations = had; });

function Page({ open, computer }: { open: boolean; computer?: string }) {
  return (
    <Drawer resizeKey="t-held" isOpen={open} onOpenChange={() => undefined} title="New Bot" primary={<Button variant="primary" onPress={() => undefined}>{computer ? 'Create Bot' : 'Sign in first'}</Button>}>
      {computer ? `Signed in on ${computer}` : 'Sign in to Claude'}
    </Drawer>
  );
}

it('closed: the body and the footer stay as they were until it is gone; opened again, they are drawn anew', async () => {
  // As in a browser: it is drawn until its closing animation ends.
  let finish: () => void = () => undefined;
  const finished = new Promise<void>((res) => { finish = res; });
  const timeline = typeof DocumentTimeline === 'undefined' ? null : (Object.create(DocumentTimeline.prototype) as unknown);
  proto.getAnimations = function (this: Element) { return this.hasAttribute('data-exiting') ? [{ playState: 'running', finished, timeline }] : []; };

  const view = render(<Page open computer="atlas" />);
  expect(screen.getByText('Signed in on atlas')).toBeInTheDocument();
  view.rerender(<Page open={false} />);
  expect(document.querySelector('[data-exiting]')).not.toBeNull();
  expect(document.body.textContent).toContain('Signed in on atlas');
  expect(document.body.textContent).toContain('Create Bot');
  expect(document.body.textContent).not.toMatch(/Sign in/);
  await act(async () => { finish(); await finished; });
  await waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull());
  view.rerender(<Page open computer="boreas" />);
  expect(screen.getByText('Signed in on boreas')).toBeInTheDocument();
  expect(document.body.textContent).not.toContain('atlas');
});

it('open: every change is drawn at once', () => {
  const view = render(<Page open />);
  expect(screen.getByText('Sign in to Claude')).toBeInTheDocument();
  view.rerender(<Page open computer="atlas" />);
  expect(screen.getByText('Signed in on atlas')).toBeInTheDocument();
  expect(screen.queryByText('Sign in to Claude')).toBeNull();
});
