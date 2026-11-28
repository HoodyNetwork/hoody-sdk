// The add menu's dialogs, opened through useAttachSources: a dialog that was replaced (another chat, another source)
// never closes the dialog in its place when its composer's answer arrives late.
import { act, render } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import type { MenuAction } from '@kit';
import { useAttachSources, type AttachDialogsShown } from './attachSources';

let shown: AttachDialogsShown | null = null;
let menu: MenuAction[] = [];
let setChat: (c: string) => void = () => {};
const added: string[][] = [];
let release: (() => void) | null = null;

function Composer() {
  const [chat, setC] = useState('chat-a');
  setChat = setC;
  const [dialog, setDialog] = useState<AttachDialogsShown | null>(null);
  shown = dialog;
  menu = useAttachSources({
    chat,
    refused: '',
    at: null,
    textRoom: 3,
    // The composer's admission, held until released: the answer of the first dialog comes after it was replaced.
    onAddFiles: (files) => new Promise<readonly File[]>((res) => { added.push(files.map((f) => f.name)); release = () => res(files); }),
    show: setDialog,
  }).menu;
  return null;
}

const press = (id: string) => act(() => { (menu.find((m) => m.id === id)!.onAction as () => void)(); });

describe('useAttachSources: a replaced dialog', () => {
  it("the first dialog's late answer, after another chat opened its own dialog, leaves that dialog open", async () => {
    render(<Composer />);
    press('computer');
    const first = shown!;
    expect(first.chat).toBe('chat-a');
    // The first dialog hands its files over; the composer holds its answer.
    let firstAdd!: Promise<readonly File[]>;
    act(() => { firstAdd = first.onAdd([new File(['x'], 'a.txt')]); });
    // Another chat: its composer closes the first dialog and opens Notes….
    act(() => setChat('chat-b'));
    expect(shown).toBeNull();
    press('notes');
    const second = shown!;
    expect(second.what).toBe('notes');
    // The first composer's answer arrives; the first dialog then closes itself, as AttachComputerDialog does.
    await act(async () => { release?.(); await firstAdd; first.onClose(); });
    expect(shown).toBe(second);
    // The second dialog's own close still closes it.
    act(() => second.onClose());
    expect(shown).toBeNull();
  });

  it('in one chat, a dialog closed and opened again is not closed by the earlier opening', () => {
    render(<Composer />);
    press('notes');
    const first = shown!;
    act(() => first.onClose());
    press('notes');
    const second = shown!;
    act(() => first.onClose());
    expect(shown).toBe(second);
  });
});
