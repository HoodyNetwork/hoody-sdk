// One press per read (prim/paint.ts useOncePerRead): two Enters in ONE terminal read (a key held a moment too long, a
// terminal that sends fast) press a dialog's primary, or the button of a drawer's primary slot, once. Anything else is
// as before: a later read presses it again, another control or a form's Enter is never refused, a replaced primary
// takes its own press.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot, Text } from '../../term/prim';
import { focusedNode, semanticsOf } from '../../term/prim/semantics';
import { OverlayHost } from '../../term/prim/Overlay';
import { Button } from '../controls/Button';
import { TextField } from '../forms/fields';
import { Form, NumberField } from '../forms/more';
import { Dialog } from './Dialog';
import { Drawer } from './Drawer';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const read = (s: string): void => { t!.renderer.stdin.emit('data', Buffer.from(s)); };
/** The next read: after the current task, with no frame drawn in between. */
const nextRead = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
const focused = (): string => {
  const r = t!.renderer as unknown as { root: never; stdin: never };
  const f = focusedNode(semanticsOf({ root: r.root, stdin: r.stdin }));
  return f ? `${f.role}:${f.name}` : 'none';
};

test('dialog: two Enters in one read press its primary once; the next read presses it again', async () => {
  const log: string[] = [];
  t = await drawTest(
    <FocusRoot><OverlayHost>
      <Dialog isOpen onOpenChange={() => {}} title="Restart the computer" primaryLabel="Restart" initialFocus="primary" onPrimary={() => log.push('restart')}>
        <Text>It is back in a minute.</Text>
      </Dialog>
    </OverlayHost></FocusRoot>,
    { width: 80, height: 20 },
  );
  await t.settle();
  expect(focused()).toBe('button:Restart');
  read('\r\r');
  expect(log).toEqual(['restart']);
  await nextRead();
  read('\r');
  expect(log).toEqual(['restart', 'restart']);
});

function TwoSteps({ log }: { log: string[] }) {
  const [step, setStep] = useState<1 | 2>(1);
  return (
    <FocusRoot><OverlayHost>
      <Dialog isOpen onOpenChange={() => {}} initialFocus="primary"
        title={step === 1 ? 'Move the computer' : 'Move it now?'}
        primaryLabel={step === 1 ? 'Next' : 'Move'}
        onPrimary={() => { if (step === 1) { log.push('next'); setStep(2); } else log.push('moved'); }}>
        <Text>{step === 1 ? 'Pick where it goes.' : 'It restarts there.'}</Text>
      </Dialog>
    </OverlayHost></FocusRoot>
  );
}

test('a two-step dialog: two Enters in one read press Next once', async () => {
  const log: string[] = [];
  t = await drawTest(<TwoSteps log={log} />, { width: 80, height: 20 });
  await t.settle();
  expect(focused()).toBe('button:Next');
  read('\r\r');
  expect(await t.settle()).toContain('Move it now?');
  expect(log).toEqual(['next']);
});

test('drawer: two Enters in one read press its primary once; the next read presses it again', async () => {
  const log: string[] = [];
  t = await drawTest(
    <FocusRoot><OverlayHost>
      <Drawer isOpen onOpenChange={() => {}} title="New key" size="sm" resizeKey="test-press-once"
        primary={<Button variant="primary" autoFocus onPress={() => log.push('create')}>Create key</Button>}>
        <Text>Body</Text>
      </Drawer>
    </OverlayHost></FocusRoot>,
    { width: 120, height: 30 },
  );
  await t.settle();
  expect(focused()).toBe('button:Create key');
  read('\r\r');
  expect(log).toEqual(['create']);
  await nextRead();
  read('\r');
  expect(log).toEqual(['create', 'create']);
});

/** Start turns the drawer busy and becomes Stop, which ends it (one slot, its button replaced). */
function StartStop({ log }: { log: string[] }) {
  const [running, setRunning] = useState(false);
  return (
    <FocusRoot><OverlayHost>
      <Drawer isOpen onOpenChange={() => {}} title="Recording" size="sm" resizeKey="test-press-once-start" busy={running}
        primary={running
          ? <Button key="stop" variant="primary" autoFocus onPress={() => { log.push('stop'); setRunning(false); }}>Stop</Button>
          : <Button key="start" variant="primary" autoFocus onPress={() => { log.push('start'); setRunning(true); }}>Start</Button>}>
        <Text>Body</Text>
      </Drawer>
    </OverlayHost></FocusRoot>
  );
}

test('drawer: Start then Stop, each in its own read, both run (as before)', async () => {
  const log: string[] = [];
  t = await drawTest(<StartStop log={log} />, { width: 120, height: 30 });
  await t.settle();
  expect(focused()).toBe('button:Start');
  read('\r');
  await t.settle();
  expect(focused()).toBe('button:Stop');
  read('\r');
  await t.settle();
  expect(log).toEqual(['start', 'stop']);
});

test('drawer: two independent forms, Enter in one, Tab, Enter in the other, in one read: both submit (as before)', async () => {
  const log: string[] = [];
  function Two() {
    const [a, setA] = useState('alpha');
    const [b, setB] = useState('beta');
    return (
      <FocusRoot><OverlayHost>
        <Drawer isOpen onOpenChange={() => {}} title="Two forms" size="sm" resizeKey="test-press-once-two"
          primary={<Button variant="primary" onPress={() => log.push('primary')}>Save</Button>}>
          <Form layout="bare" onSubmit={() => log.push(`a:${a}`)}><TextField label="First" value={a} onChange={setA} autoFocus /></Form>
          <Form layout="bare" onSubmit={() => log.push(`b:${b}`)}><TextField label="Second" value={b} onChange={setB} /></Form>
        </Drawer>
      </OverlayHost></FocusRoot>
    );
  }
  t = await drawTest(<Two />, { width: 120, height: 30 });
  await t.settle();
  expect(focused()).toBe('textbox:First');
  read('\r\t\r');
  await t.settle();
  expect(log).toEqual(['a:alpha', 'b:beta']);
});

test('drawer form: a refused submit, the value typed, Tab, Enter, in one read: the second submit runs (as before)', async () => {
  const log: string[] = [];
  function Record() {
    const [server, setServer] = useState('');
    const [priority, setPriority] = useState(10);
    const submit = () => { if (server.trim() === '') { log.push('problem'); return; } log.push(`send:${server}:${priority}`); };
    return (
      <FocusRoot><OverlayHost>
        <Drawer isOpen onOpenChange={() => {}} title="Add a record" size="sm" resizeKey="test-press-once-dns"
          primary={<Button variant="primary" onPress={submit}>Add record</Button>}>
          <Form layout="bare" onSubmit={submit}>
            <TextField label="Mail server" value={server} onChange={setServer} autoFocus />
            <NumberField label="Priority" value={priority} onChange={setPriority} />
          </Form>
        </Drawer>
      </OverlayHost></FocusRoot>
    );
  }
  t = await drawTest(<Record />, { width: 120, height: 30 });
  await t.settle();
  expect(focused()).toBe('textbox:Mail server');
  read('\rmx1.example.net\t\r');
  await t.settle();
  expect(log).toEqual(['problem', 'send:mx1.example.net:10']);
});
