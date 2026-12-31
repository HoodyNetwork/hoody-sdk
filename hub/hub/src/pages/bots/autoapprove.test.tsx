// A new Bot starts with Allow everything On, and its state is always on the page as a button with the words of every chat
// ("Ask when needed", "Allow everything"). The button opens the setting (Settings > Behaviour); it never changes it. The state is On or Off only
// when the Bot says so and every open task agrees; a task that has not confirmed, or a read without the tasks, is Mixed or Unknown,
// never Off, and a change whose answer was lost is Unconfirmed. A task's approval card opens the same setting (work.open.test).
import { fireEvent, render, screen } from '@app/testing';
import { describe, expect, it, vi } from 'vitest';
import { viewOf, yoloUnappliedOf, type BotView, type Change, type SavedSettings, type SettingsPatch } from './data';
import { AutoApprove, AutoApproveNote, autoStateOf, chipWordOf } from './parts/AutoApprove';
import strings from './strings.en.json';

type Sent = { patch: SettingsPatch; uid?: string; revision?: number };
const bot = (extra: Partial<BotView> = {}): BotView => ({ key: 'c1~global~chief', uid: 'u-1', name: 'Chief', yolo: true, yoloUnapplied: { pending: 0, refused: 0 }, guardrailRevision: 6, ...extra }) as BotView;
function change(o: { outcome?: string; running?: boolean; code?: string } = {}) {
  const run = vi.fn(async (_v: Sent) => ({ outcome: 'done' as const }));
  const readBack = vi.fn(async () => true);
  const dismiss = vi.fn();
  const c = { run, outcome: o.outcome ?? 'idle', running: o.running ?? false, code: o.code, data: undefined, details: undefined, idem: undefined, readBack, dismiss, reset: () => undefined, held: () => (o.outcome === 'pending' ? [{ identity: {}, hold: 'h1' }] : []) } as unknown as Change<SavedSettings, Sent>;
  return { c, run, readBack, dismiss };
}
const chip = (name: string | RegExp) => screen.getByRole('button', { name });
const open = (label: string) => `${label}. Open settings.`;

describe('a read that does not say whether it is on', () => {
  it('is Unknown, never Off, even with an empty list of tasks behind', () => {
    for (const yolo of [undefined, null, 'false']) {
      const v = viewOf({ id: 'chief', uid: 'u-1', yolo, yolo_unapplied: [] }, 'c1~global~chief');
      expect(autoStateOf(v)).toBe('unknown');
    }
    expect(autoStateOf(viewOf({ id: 'chief', uid: 'u-1', yolo: false, yolo_unapplied: [] }, 'c1~global~chief'))).toBe('off');
  });
});

describe('the Allow everything button', () => {
  it('names the setting and its state, and is a plain button (no pressed state)', () => {
    const on = render(<AutoApprove bot={bot({ yolo: true })} save={change().c} onOpen={() => undefined} />);
    expect(chip(open(strings['allow.chipOn']))).not.toHaveAttribute('aria-pressed');
    expect(chip(open(strings['allow.chipOn']))).toHaveTextContent(strings['allow.chipOn']);
    on.unmount();
    render(<AutoApprove bot={bot({ yolo: false })} save={change().c} onOpen={() => undefined} />);
    expect(chip(open(strings['allow.chipOff']))).toHaveTextContent(strings['allow.chipOff']);
  });

  it('a press opens the setting and never changes it', () => {
    const { c, run } = change();
    const onOpen = vi.fn();
    render(<AutoApprove bot={bot({ yolo: true })} save={c} onOpen={onOpen} />);
    fireEvent.click(chip(open(strings['allow.chipOn'])));
    expect(onOpen).toHaveBeenCalledOnce();
    expect(run).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('a change on its way says Saving and stays pressable; a lost answer says Unconfirmed and never sends again', () => {
    const onOpen = vi.fn();
    const r = render(<AutoApprove bot={bot()} save={change({ running: true }).c} onOpen={onOpen} />);
    fireEvent.click(chip(open(strings['allow.chipSaving'])));
    expect(onOpen).toHaveBeenCalledOnce();
    r.unmount();
    const { c, run, readBack } = change({ outcome: 'pending' });
    render(<AutoApprove bot={bot({ yolo: false })} save={c} onOpen={onOpen} />);
    fireEvent.click(chip(open(strings['allow.chipMaybe'])));
    expect(run).not.toHaveBeenCalled();
    expect(readBack).not.toHaveBeenCalled();
  });
});

describe('the button never says Off or On that the tasks have not confirmed', () => {
  it('Off for the Bot with tasks that have not confirmed is Mixed, not Off', () => {
    render(<AutoApprove bot={bot({ yolo: false, yoloUnapplied: { pending: 2, refused: 0 } })} save={change().c} onOpen={() => undefined} />);
    expect(chip(open(strings['allow.chipMixed']))).toBeTruthy();
    expect(screen.queryByRole('button', { name: open(strings['allow.chipOff']) })).toBeNull();
  });
  it('On with a task whose approval policy refuses it is Mixed', () => {
    render(<AutoApprove bot={bot({ yolo: true, yoloUnapplied: { pending: 0, refused: 1 } })} save={change().c} onOpen={() => undefined} />);
    expect(chip(open(strings['allow.chipMixed']))).toBeTruthy();
  });
  it('a read that does not carry the tasks is Unknown, never On or Off', () => {
    const a = render(<AutoApprove bot={bot({ yolo: false, yoloUnapplied: undefined })} save={change().c} onOpen={() => undefined} />);
    expect(chip(open(strings['allow.chipUnknown']))).toBeTruthy();
    a.unmount();
    render(<AutoApprove bot={bot({ yolo: true, yoloUnapplied: undefined })} save={change().c} onOpen={() => undefined} />);
    expect(chip(open(strings['allow.chipUnknown']))).toBeTruthy();
  });
  it('autoStateOf: only an empty task list confirms On or Off', () => {
    expect(autoStateOf({ yolo: true, yoloUnapplied: { pending: 0, refused: 0 } })).toBe('on');
    expect(autoStateOf({ yolo: false, yoloUnapplied: { pending: 0, refused: 0 } })).toBe('off');
    expect(autoStateOf({ yolo: false, yoloUnapplied: { pending: 0, refused: 1 } })).toBe('mixed-off');
    expect(autoStateOf({ yolo: true, yoloUnapplied: { pending: 1, refused: 1 } })).toBe('mixed-on');
    expect(autoStateOf({ yolo: true, yoloUnapplied: { pending: 0, refused: 1 } })).toBe('refused');
    expect(autoStateOf({ yolo: false })).toBe('unknown');
  });
  it('chipWordOf: a lost answer wins over a running save, and both over the state', () => {
    expect(chipWordOf('on', { outcome: 'pending', running: true } as never)).toBe('maybe');
    expect(chipWordOf('off', { outcome: 'idle', running: true } as never)).toBe('saving');
    expect(chipWordOf('refused', { outcome: 'idle', running: false } as never)).toBe('mixed');
    expect(chipWordOf('mixed-off', { outcome: 'done', running: false } as never)).toBe('mixed');
    expect(chipWordOf('unknown', { outcome: 'idle', running: false } as never)).toBe('unknown');
  });
});

describe('the Allow everything note', () => {
  it('says a refused change was not made, and a lost answer may have gone through, with Check again', () => {
    const f = render(<AutoApproveNote save={change({ outcome: 'failed' }).c} />);
    expect(screen.getByText(strings['autoapprove.failed'])).toBeTruthy();
    f.unmount();
    const { c, readBack } = change({ outcome: 'pending' });
    render(<AutoApproveNote save={c} />);
    expect(screen.getByText(strings['autoapprove.unknown'])).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Check again/ }));
    expect(readBack).toHaveBeenCalledOnce();
  });
  it('shows nothing when there is nothing to say', () => {
    const { container } = render(<AutoApproveNote save={change().c} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('the tasks Allow everything has not reached', () => {
  it('counts a refused row apart from the ones still being sent, and none as none', () => {
    expect(yoloUnappliedOf([])).toEqual({ pending: 0, refused: 0 });
    expect(yoloUnappliedOf([{ session_id: 'a', state: 'pending' }, { session_id: 'b', state: 'refused' }, { session_id: 'c', state: 'refused' }])).toEqual({ pending: 1, refused: 2 });
  });
});
