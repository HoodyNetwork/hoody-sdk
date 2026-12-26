// Keys that come together: one terminal read holds several keys (a slow connection, a key held a moment too long), and the
// engine hands them out before React draws. The one rule is in term/prim/Overlay.ts ("Keys that come together").
//
// | # | What a person does | Test |
// |---|---|---|
// | 1 | Enter twice on a menu entry: it runs once | 'menu: ...' |
// | 2 | Enter opens a menu and Down comes with it: Down moves in the menu, not on the page | 'menu: Enter and Down ...' |
// | 3 | Enter twice on a button: once; a press of the next read is a new press | 'button: ...' |
// | 4 | Enter twice in a form's field: one submit | 'form: ...' |
// | 5 | Two buttons, Enter, Tab, Enter: both are pressed | 'two buttons: ...' |
// | 6 | Text stays text: rows of a note, spaces in a field | 'text: ...' |
import { afterEach, expect, test } from 'bun:test';
import { useState, type ReactNode } from 'react';
import { drawTest, type TestTerm } from '../prim/testing';
import { FocusRoot, Pressable, Text, useKeys } from '../prim';
import { OverlayHost } from '../prim/Overlay';
import { ActionMenu } from '../../kit/overlays/Menu';
import { Dialog } from '../../kit/overlays/Dialog';
import { TextField } from '../../kit/forms/fields';
import { Form } from '../../kit/forms/more';
import { MenuFrame } from '../shell/Menus';
import { openMenu, resetMenusForTests, useOpenMenu } from '../shell/menus-store';

let t: TestTerm | null = null;
afterEach(async () => { resetMenusForTests(); await t?.dispose(); t = null; });

/** All of `bytes` in one read of the terminal. */
const oneRead = (bytes: string): void => { (t!.renderer as unknown as { stdin: { emit(e: string, b: Buffer): void } }).stdin.emit('data', Buffer.from(bytes)); };
const DOWN = '\x1b[B';
/** The next read, with no frame drawn in between. */
const nextRead = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
const show = async (page: ReactNode): Promise<string> => { t = await drawTest(<FocusRoot><OverlayHost>{page}</OverlayHost></FocusRoot>, { width: 80, height: 24 }); return t.settle(); };

function WithMenu({ log }: { log: string[] }) {
  useKeys((k) => { if (k.name === 'down') log.push('page:down'); return false; });
  return (
    <ActionMenu label="Computer actions" placement="bottom start" items={[
      { id: 'restart', label: 'Restart', onAction: () => log.push('restart') },
      { id: 'rename', label: 'Rename', onAction: () => log.push('rename') },
      { id: 'logs', label: 'Logs', onAction: () => log.push('logs') },
    ]} />
  );
}

test('menu: Down, Enter and Enter in one read run the entry once', async () => {
  const log: string[] = [];
  await show(<WithMenu log={log} />);
  oneRead('\t');
  await t!.settle();
  oneRead('\r');
  expect(await t!.settle()).toContain('Rename');
  oneRead(DOWN + '\r\r');
  const f = await t!.settle();
  expect(log).toEqual(['rename']);
  expect(f).not.toContain('Rename');
});

test('menu: Enter and Down in one read open it on its second entry, the page behind it gets no Down', async () => {
  const log: string[] = [];
  await show(<WithMenu log={log} />);
  oneRead('\t');
  await t!.settle();
  oneRead('\r' + DOWN);
  await t!.settle();
  expect(log).toEqual([]);
  oneRead('\r');
  await t!.settle();
  expect(log).toEqual(['rename']);
});

test('menu: Enter, Down, Down and Enter in one read run the third entry, once', async () => {
  const log: string[] = [];
  await show(<WithMenu log={log} />);
  oneRead('\t');
  await t!.settle();
  oneRead('\r' + DOWN + DOWN + '\r');
  await t!.settle();
  expect(log).toEqual(['logs']);
});

test('a menu of the shell: Down, Enter and Enter in one read run the row once', async () => {
  const log: string[] = [];
  const rows = ['a', 'b', 'c'].map((id) => ({ id, label: `Realm ${id}`, run: () => { log.push(id); } }));
  const Host = () => <MenuFrame title="Realms" open={useOpenMenu() === 'realm'} rows={rows} initial="a" />;
  await show(<Host />);
  openMenu('realm');
  await t!.settle();
  oneRead(DOWN);
  await t!.settle();
  oneRead('\r\r');
  await t!.settle();
  expect(log).toEqual(['b']);
});

test('button: Enter twice in one read press it once, Space the same; the next read presses it again', async () => {
  const log: string[] = [];
  await show(<Pressable autoFocus onPress={() => log.push('go')}><Text>Go</Text></Pressable>);
  oneRead('\r\r');
  expect(log).toEqual(['go']);
  await nextRead();
  oneRead('  ');
  expect(log).toEqual(['go', 'go']);
  await nextRead();
  oneRead('\r');
  expect(log).toEqual(['go', 'go', 'go']);
});

test('two buttons: Enter, Tab and Enter in one read press both', async () => {
  const log: string[] = [];
  await show(<><Pressable autoFocus onPress={() => log.push('a')}><Text>A</Text></Pressable><Pressable onPress={() => log.push('b')}><Text>B</Text></Pressable></>);
  oneRead('\r\t\r');
  await t!.settle();
  expect(log).toEqual(['a', 'b']);
});

test('a button that opens a question: Enter twice in one read opens it and answers nothing', async () => {
  const log: string[] = [];
  function Ask() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Pressable autoFocus onPress={() => { log.push('ask'); setOpen(true); }}><Text>Delete</Text></Pressable>
        <Dialog isOpen={open} onOpenChange={setOpen} title="Delete the computer?" primaryLabel="Yes, delete" initialFocus="primary" onPrimary={() => log.push('deleted')}><Text>Its files go too.</Text></Dialog>
      </>
    );
  }
  await show(<Ask />);
  oneRead('\r\r');
  expect(await t!.settle()).toContain('Yes, delete');
  expect(log).toEqual(['ask']);
});

test('form: Enter twice in one read in a field submit once; the next read submits again', async () => {
  const log: string[] = [];
  function Contact() {
    const [name, setName] = useState('Ada');
    return <Form layout="bare" onSubmit={() => log.push(`save:${name}`)}><TextField label="Name" value={name} onChange={setName} autoFocus /></Form>;
  }
  await show(<Contact />);
  oneRead('\r\r');
  await t!.settle();
  expect(log).toEqual(['save:Ada']);
  oneRead('\r');
  await t!.settle();
  expect(log).toEqual(['save:Ada', 'save:Ada']);
});

test('text: two Enters in a note of several rows are two rows, two spaces in a field are two spaces', async () => {
  let note = '';
  let line = '';
  function Fields() {
    const [a, setA] = useState('');
    const [b, setB] = useState('');
    note = a;
    line = b;
    return <><TextField label="Note" multiline rows={5} value={a} onChange={setA} autoFocus /><TextField label="Line" value={b} onChange={setB} /></>;
  }
  await show(<Fields />);
  oneRead('a\r\rb');
  await t!.settle();
  expect(note).toBe('a\n\nb');
  oneRead('\t');
  await t!.settle();
  oneRead('c  d');
  await t!.settle();
  expect(line).toBe('c  d');
});
