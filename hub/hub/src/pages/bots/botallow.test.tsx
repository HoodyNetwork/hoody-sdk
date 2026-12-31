// The Bot's message box says whether its tasks ask first (parts/BotAllow.tsx), and changes it: off goes at once, on asks before it is sent,
// and what is not known (a task that has not taken it over, a save without an answer) is never said as "Ask when needed".
// drawn: the change goes from the menu over the confirm to one request, and the control says "Saving" until the Bot is read again
import { render, screen, userEvent, waitFor } from '@app/testing';
import { describe, expect, it, vi } from 'vitest';
import modes from '@kit/agent/ApprovalMode.strings.en.json';
import { viewOf, type BotView, type Delegate, type SavedSettings } from './data';
import { AutoApprove, settingsLeaveOpen } from './parts/AutoApprove';
import { BotAllow,BotAllowConfirm, useAllowSwitch, type AllowSave } from './parts/BotAllow';
import strings from './strings.en.json';

const bot = (extra: Partial<BotView> = {}): BotView => ({ key: 'c1~global~chief', uid: 'u-1', name: 'Chief', yolo: false, yoloUnapplied: { pending: 0, refused: 0 }, guardrailRevision: 6, ...extra }) as BotView;
const tasks = [{ sessionId: 's-1', title: 'Read the deploy log' }, { sessionId: 's-2', title: 'Write the notes' }] as unknown as Delegate[];
const saving = (over: Partial<AllowSave> = {}) => {
  const run = vi.fn(async () => ({ outcome: 'done' as const, data: { revision: 7 } as SavedSettings }));
  return { run, save: { run, outcome: 'idle', running: false, ...over } as unknown as AllowSave };
};
const onAll = vi.fn();
const onSettings = vi.fn();

function Pane({ of, save, isAsked = false, isHeld = false, isAway = false, open }: { of: BotView; save: AllowSave; isAsked?: boolean; isHeld?: boolean; isAway?: boolean; open?: 'saving' | 'maybe' }) {
  const allow = useAllowSwitch(of, save);
  return (
    <>
      <BotAllow bot={of} tasks={tasks} allow={allow} isHeld={isHeld} open={open} isAway={isAway} onAll={onAll} onSettings={onSettings} />
      <BotAllowConfirm bot={of} allow={allow} isAsked={isAsked} canSend onClose={() => undefined} />
    </>
  );
}
const chip = () => screen.getByRole('button', { name: /^Approvals: / });
const item = (name: string) => screen.findByRole('menuitemradio', { name: new RegExp(`^${name}`) });

describe('the state in the box', () => {
  it('has the words of an agent\'s chat', () => {
    const { save } = saving();
    const { rerender } = render(<Pane of={bot()} save={save} />);
    expect(chip()).toHaveTextContent(modes['am.state.default']);
    rerender(<Pane of={bot({ yolo: true })} save={save} />);
    expect(chip()).toHaveTextContent(modes['am.state.everything']);
  });

  it('is Mixed, Unknown or Unconfirmed where it cannot be told, never "Ask when needed"', () => {
    const { save } = saving();
    const { rerender } = render(<Pane of={bot({ yoloUnapplied: { pending: 1, refused: 0 } })} save={save} />);
    expect(chip()).toHaveTextContent(strings['allow.chipMixed']);
    rerender(<Pane of={bot({ yoloUnknown: true })} save={save} />);
    expect(chip()).toHaveTextContent(strings['allow.chipUnknown']);
    rerender(<Pane of={bot()} save={saving({ outcome: 'pending' }).save} />);
    expect(chip()).toHaveTextContent(strings['allow.chipMaybe']);
  });
});

describe('the menu', () => {
  it('turns it off at once, fenced by the revision, and says Saving until the Bot is read again', async () => {
    const { save, run } = saving();
    const { rerender } = render(<Pane of={bot({ yolo: true })} save={save} />);
    await userEvent.click(chip());
    await userEvent.click(await item(modes['am.opt.default']));
    expect(run).toHaveBeenCalledExactlyOnceWith({ patch: { yolo: false }, uid: 'u-1', revision: 6 });
    await waitFor(() => expect(chip()).toHaveTextContent(strings['allow.chipSaving']));
    rerender(<Pane of={bot({ guardrailRevision: 7 })} save={save} />);
    expect(chip()).toHaveTextContent(modes['am.state.default']);
  });

  it('asks before it turns it on, and sends nothing until then', async () => {
    const { save, run } = saving();
    const { rerender } = render(<Pane of={bot()} save={save} />);
    await userEvent.click(chip());
    await userEvent.click(await item(modes['am.opt.everything']));
    expect(onAll).toHaveBeenCalledOnce();
    expect(run).not.toHaveBeenCalled();
    rerender(<Pane of={bot()} save={save} isAsked />);
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(strings['allow.confirmOthers']);
    await userEvent.click(screen.getByRole('button', { name: strings['autoapprove.confirmGo'] }));
    expect(run).toHaveBeenCalledExactlyOnceWith({ patch: { yolo: true }, uid: 'u-1', revision: 6 });
  });

  it('names the tasks that have not taken it over, and those that keep asking', async () => {
    render(<Pane of={bot({ yolo: true, yoloUnapplied: { pending: 1, refused: 1 }, yoloLate: [{ sessionId: 's-1', refused: false }, { sessionId: 's-2', refused: true }] })} save={saving().save} />);
    await userEvent.click(chip());
    const menu = await screen.findByRole('menu');
    expect(menu).toHaveTextContent('Not in effect yet for: Read the deploy log.');
    expect(menu).toHaveTextContent('Keeps asking, by its own setting: Write the notes.');
  });

  it('changes nothing while Settings saves, or the Bot is away, and still leads to Settings', async () => {
    const { save, run } = saving();
    for (const at of [{ isHeld: true }, { isAway: true }]) {
      const r = render(<Pane of={bot({ yolo: true })} save={save} {...at} />);
      await userEvent.click(chip());
      expect(await item(modes['am.opt.default'])).toHaveAttribute('aria-disabled', 'true');
      await userEvent.click(screen.getByRole('menuitem', { name: strings['allow.box.settings'] }));
      r.unmount();
    }
    expect(run).not.toHaveBeenCalled();
    expect(onSettings).toHaveBeenCalledTimes(2);
  });
});

describe('a save of Settings', () => {
  const last = (allow = false) => ({ bot: 'c1~global~chief:u-1', hook: 'save' as const, section: 'behaviour' as const, allow });
  const held = (over: Partial<AllowSave>) => saving({ held: () => undefined, ...over }).save;
  /** A save without an answer, by the fields it sent. */
  const lost = (fields: string) => held({ outcome: 'pending', held: () => [{ identity: { botKey: 'c1~global~chief', fields, rules: false }, hold: 'h-1' }] });

  it('leaves the setting open only where it may have changed it', () => {
    expect(settingsLeaveOpen(lost('instructions,name,role,yolo'), last(true), 6)).toBe('maybe');
    // After a reload only the held save itself says what it sent.
    expect(settingsLeaveOpen(lost('instructions,name,role,yolo'), undefined, 6)).toBe('maybe');
    expect(settingsLeaveOpen(lost('instructions,name,role,yolo'), last(), 6)).toBeUndefined();
    expect(settingsLeaveOpen(held({ outcome: 'pending' }), undefined, 6)).toBe('maybe');
    expect(settingsLeaveOpen(held({ outcome: 'running', running: true }), last(true), 6)).toBe('saving');
    expect(settingsLeaveOpen(held({ outcome: 'running', running: true }), last(), 6)).toBeUndefined();
    const done = held({ outcome: 'done', data: { revision: 7 } as SavedSettings });
    expect(settingsLeaveOpen(done, last(true), 6)).toBe('saving');
    expect(settingsLeaveOpen(done, last(true), 7)).toBeUndefined();
    expect(settingsLeaveOpen(held({ outcome: 'failed' }), last(true), 6)).toBeUndefined();
  });

  it('is not one of the thinking level or of Files, sent from the message box, whatever Settings saved before', () => {
    for (const before of [undefined, last(true), last()]) {
      expect(settingsLeaveOpen(lost('effort'), before, 6)).toBeUndefined();
      expect(settingsLeaveOpen(lost('files'), before, 6)).toBeUndefined();
      expect(settingsLeaveOpen(held({ outcome: 'running', running: true }), before, 6, true)).toBeUndefined();
    }
  });

  it('is said in the box and in About as Unconfirmed, never as the last read, and nothing is chosen in the menu', async () => {
    const { save, run } = saving();
    render(<><Pane of={bot()} save={save} isHeld open="maybe" /><AutoApprove bot={bot()} save={save} open="maybe" onOpen={() => undefined} /></>);
    expect(chip()).toHaveTextContent(strings['allow.chipMaybe']);
    expect(screen.getAllByText(strings['allow.chipMaybe'])).toHaveLength(2);
    await userEvent.click(chip());
    for (const name of [modes['am.opt.default'], modes['am.opt.everything']]) {
      expect(await item(name)).toHaveAttribute('aria-checked', 'false');
      expect(await item(name)).toHaveAttribute('aria-disabled', 'true');
    }
    expect(run).not.toHaveBeenCalled();
  });
});

it('a read names the sessions that have not taken it over', () => {
  const v = viewOf({ id: 'chief', uid: 'u-1', yolo: true, yolo_unapplied: [{ session_id: 'a', state: 'pending' }, { session_id: 'b', state: 'refused' }] }, 'c1~global~chief');
  expect(v.yoloLate).toEqual([{ sessionId: 'a', refused: false }, { sessionId: 'b', refused: true }]);
  expect(viewOf({ id: 'chief', uid: 'u-1', yolo: true, yolo_unapplied: [] }, 'c1~global~chief').yoloLate).toBeUndefined();
});
