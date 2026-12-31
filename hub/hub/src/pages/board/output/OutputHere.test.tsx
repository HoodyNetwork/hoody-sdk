// OutputHere: the arrow row that opens a started program's own terminal on the page. Nothing is asked while it is closed; a number the
// computer no longer lists never gets a frame (it would start a new shell); closing takes the frame away; the choice is kept.
// drawn: whether a frame is on the page or gone, and with it the connection, is only true of the drawn row
import type * as Core from '@core';
import { localSetting, type Target } from '@core';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as FrameFile from '../parts/Frame';
import type * as Links from '../links';
import strings from './output.strings.en.json';

type State = 'loading' | 'loaded' | 'slow' | 'failed';
const S = vi.hoisted(() => ({
  asked: [] as string[],
  answer: (): Promise<unknown> => Promise.resolve([]),
  urls: { url: 'https://terminal.example.test/', shareUrl: 'https://terminal.example.test/' } as { url: string; shareUrl: string } | null,
  say: null as ((s: 'loading' | 'loaded' | 'slow' | 'failed') => void) | null,
}));
vi.mock('@core', async (orig) => ({
  ...(await orig<typeof Core>()),
  fixtureModeActive: () => false,
  useOwnProject: () => true,
  boardSend: (_kit: unknown, method: string, path: string) => { S.asked.push(`${method} ${path}`); return S.answer(); },
}));
vi.mock('../links', async (orig) => ({ ...(await orig<typeof Links>()), useInlineProgramUrls: () => S.urls }));
vi.mock('../parts/Frame', async (orig) => ({
  ...(await orig<typeof FrameFile>()),
  Frame: (p: { src: string; title: string; onState: (s: State) => void }) => { S.say = p.onState; return <div data-testid="frame" data-src={p.src} title={p.title} />; },
}));
const { OutputHere } = await import('./OutputHere');

const target = { project: { id: 'a'.repeat(24) }, container: { id: 'b'.repeat(24), server_name: 'n1' } } as Target;
const shown = (more: Partial<Parameters<typeof OutputHere>[0]> = {}) => render(<OutputHere target={target} session={8004} name="Firefox" href="https://terminal.example.test/full" {...more} />);
const row = () => screen.getByRole('button', { name: new RegExp(`^${strings.row}`) });

beforeEach(() => {
  localSetting('hub.v3.pane.output').set(null);
  S.asked.length = 0;
  S.answer = () => Promise.resolve([{ terminal_id: 8004 }]);
  S.urls = { url: 'https://terminal.example.test/', shareUrl: 'https://terminal.example.test/' };
  S.say = null;
});

describe('OutputHere', () => {
  it('closed it asks nothing and has no frame; one press opens the terminal here, the next takes it away', async () => {
    shown();
    expect(row()).toHaveAttribute('aria-expanded', 'false');
    expect(S.asked).toEqual([]);
    expect(screen.queryByTestId('frame')).toBeNull();
    expect(screen.getByRole('link', { name: strings.whole })).toHaveAttribute('href', 'https://terminal.example.test/full');
    await userEvent.click(row());
    const frame = await screen.findByTestId('frame');
    expect(frame).toHaveAttribute('title', strings.title.replace('{{name}}', 'Firefox'));
    expect(S.asked).toEqual(['GET /api/v1/terminal/sessions']);
    expect(screen.getByText(strings['say.loading'])).toBeInTheDocument();
    act(() => S.say!('loaded'));
    expect(screen.queryByRole('status')).toBeNull();
    await userEvent.click(row());
    expect(screen.queryByTestId('frame')).toBeNull();
    expect(row()).toHaveAttribute('aria-expanded', 'false');
  });

  it('open is remembered for the next place; a bar at the foot starts closed and changes nothing of it', async () => {
    const first = shown();
    await userEvent.click(row());
    first.unmount();
    const second = shown();
    expect(row()).toHaveAttribute('aria-expanded', 'true');
    second.unmount();
    const away = vi.fn();
    const foot = shown({ place: 'foot', onDismiss: away });
    expect(row()).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(row());
    await userEvent.click(row());
    await userEvent.click(screen.getByRole('button', { name: strings.dismiss }));
    expect(away).toHaveBeenCalledOnce();
    foot.unmount();
    shown();
    expect(row()).toHaveAttribute('aria-expanded', 'true');
  });

  it('a terminal that is gone gets no frame, only the words', async () => {
    S.answer = () => Promise.resolve([{ terminal_id: 1 }]);
    shown();
    await userEvent.click(row());
    expect(await screen.findByText(strings['say.ended'])).toBeInTheDocument();
    expect(screen.queryByTestId('frame')).toBeNull();
  });

  it('a computer that does not answer says so in the frame\'s place; Try again asks once more', async () => {
    S.answer = () => Promise.reject(new Error('no answer'));
    shown();
    await userEvent.click(row());
    expect(await screen.findByText(strings['say.failed'])).toBeInTheDocument();
    expect(screen.queryByTestId('frame')).toBeNull();
    S.answer = () => Promise.resolve([{ terminal_id: 8004 }]);
    await userEvent.click(screen.getByRole('button', { name: strings.again }));
    expect(await screen.findByTestId('frame')).toBeInTheDocument();
    expect(S.asked).toHaveLength(2);
  });
});
