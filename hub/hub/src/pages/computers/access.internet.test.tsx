// The row Internet of the place Access (parts/inside/access/Internet.tsx): one choice, and what a change says is never left behind
// the frame that is not shown.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Internet } from './parts/inside/access/Internet';
import fw from './parts/Firewall.strings.en.json';
import own from './parts/inside/access/strings.en.json';

const at = (held: boolean, blocking = false) => <Internet held={held} blocking={blocking} access={<p>the answer</p>} proxy={<p>the exit</p>} />;
const press = (name: string) => userEvent.click(screen.getByRole('radio', { name }));

describe('computers: Internet in Access, which frame shows', () => {
  it('opened over a change of the exit that waits, it stays on the proxy when the answer is there', () => {
    const r = render(at(true));
    expect(screen.getByText('the exit')).toBeVisible();
    r.rerender(at(false));
    expect(screen.getByText('the exit')).toBeVisible();
    expect(screen.getByText('the answer')).not.toBeVisible();
  });

  it('a change of the exit that begins to wait brings the proxy, and the person can still go back', async () => {
    const r = render(at(false));
    expect(screen.getByText('the answer')).toBeVisible();
    r.rerender(at(true));
    expect(screen.getByText('the exit')).toBeVisible();
    await press(fw['ni.title']);
    expect(screen.getByText('the answer')).toBeVisible();
    r.rerender(at(true));
    expect(screen.getByText('the answer')).toBeVisible();
  });

  it('blocking asked for in the window of the exit brings internet access, where it is said, and stays there', async () => {
    const r = render(at(false));
    await press(own['out.proxy']);
    expect(screen.getByText('the exit')).toBeVisible();
    r.rerender(at(false, true));
    expect(screen.getByText('the answer')).toBeVisible();
    r.rerender(at(false, false));
    expect(screen.getByText('the answer')).toBeVisible();
  });

  it('without a proxy there is no choice', () => {
    render(<Internet held={false} access={<p>the answer</p>} />);
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getByText('the answer')).toBeVisible();
  });
});
