// "Run a program", Docker image: the state of its form. What is sent, held and checked is useAdd's, as for a command: the
// form makes one `docker run` line, and the computer keeps it as a program (or runs it once). Values of variables stand in
// useAdd's own rows, so they are masked, checked and withheld from every message as everywhere on this page.
//   - Ports and folders nobody touched are what the image names itself; they follow the image, the name and the computer.
//   - "In a terminal" is not sent from here: the launcher opens the image (../../../apps/launch/run/ImageWay).
//   - The computer is asked once more at the press: a port or a name may be in use by now. When that changes the line,
//     nothing is sent and the window says so; the next press goes on from there.
//   - `edit`: the same form over a program that is kept already. It sends nothing itself: `save` gets the line (../../parts/
//     DockerEdit.tsx). The values of its variables are not known here: a row left empty keeps the stored one.
import type { Target } from '@core';
import { useEffect, useRef, useState } from 'react';
import { freeName } from '../../keep/keep.pure';
import { EMPTY_ADD, withMode, type AddForm, type Policy } from '../../sandbox/addform';
import { useAdd } from '../../sandbox/useAdd';
import { nameFor } from '../name.pure';
import { EMPTY_DOCKER, commandOf, daemonWaits, doorOf, keptOf, parseRun, problemsOf, reachOf, risky, shortName, suggestedFolders, suggestedPorts, uncovered, type DockerForm, type Part, type PasteNote, type Whole } from './docker.pure';
import { useDockerHere, useImageRead, useOthersWithDocker } from './reads';

export type How = 'keep' | 'once' | 'terminal';
const START: AddForm = { ...EMPTY_ADD, boot: true };

/** What an edit asks for: the whole form, as the fields of the program. */
export interface DockerSave {
  name: string;
  command: string;
  /** value null: it keeps the stored one. */
  env: { name: string; value: string | null }[];
  policy: Policy;
  boot: boolean;
  /** Its first port with an address. */
  port: number | null;
  /** What the daemon waits at a Stop; undefined: its default. */
  stopWait: number | undefined;
}
export interface DockerEditing {
  form: DockerForm;
  /** Names of the variables it has. */
  env: readonly string[];
  policy: Policy;
  boot: boolean;
  save: (next: DockerSave) => void;
}

export interface UseDockerInput {
  target: Target | null;
  /** The window shows this way. */
  on: boolean;
  openState: readonly [boolean, (open: boolean) => void];
  onAdded: (key: string) => void | Promise<void>;
  /** Names of the other programs the computer has. */
  taken: ReadonlySet<string>;
  /** Its form is read once, as it is first drawn. */
  edit?: DockerEditing;
}

export function useDocker({ target, on, openState, onAdded, taken, edit }: UseDockerInput) {
  const [first] = useState(edit);
  const [d, setD] = useState<DockerForm>(first?.form ?? EMPTY_DOCKER);
  const [start] = useState<AddForm>(first ? { ...START, policy: first.policy, boot: first.boot } : START);
  const [how, setHowOnly] = useState<How>('keep');
  const [notes, setNotes] = useState<PasteNote[]>([]);
  const [open, setOpen] = useState<Partial<Record<Part | 'line', boolean>>>({});
  const [tried, setTried] = useState(false);
  /** The computer said something new at the press, so nothing was sent. */
  const [moved, setMoved] = useState(false);
  const { here, again, look } = useDockerHere(target, on);
  /** Why no image can start on this computer. */
  const off = here && here.docker !== 'up' ? here.docker : null;
  const others = useOthersWithDocker(target?.container.id, on && !first && off !== null);
  const read = useImageRead(target, on && how !== 'terminal' && !off, d.image);

  const facts = read.state === 'found' ? read.facts : null;
  // An edited program's own container has its name and its ports.
  const wasName = first?.form.name;
  const wasPorts = (first?.form.ports ?? []).map((p) => p.host);
  const listening = (here?.listening ?? []).filter((l) => !wasPorts.includes(l.slice(l.lastIndexOf(':') + 1)));
  const used = [...taken, ...(here?.containers ?? []).filter((c) => c !== wasName)];
  const own = d.name.trim();
  const name = own || (d.image.trim() ? freeName(nameFor(shortName(d.image.trim())), new Set(used)) : '');
  const whole: Whole = { ...d, name, ports: d.ports ?? suggestedPorts(facts, listening), folders: d.folders ?? suggestedFolders(facts, name) };
  // The first port others may open is the one its address leads to.
  const door = doorOf(whole);
  const who = reachOf(whole);
  /** Volumes from before: the image finds its old data in them, and its old password. */
  const old = first ? [] : whole.folders.filter((v) => v.kind === 'volume' && (here?.volumes ?? []).includes(v.from.trim())).map((v) => v.from.trim());

  const stays = (r: { name: string; value: string }): boolean => !!first && r.value === '' && first.env.includes(r.name.trim());
  /** A row that keeps its stored value counts as set. */
  const known = (rows: readonly { name: string; value: string }[]) => rows.map((r) => (stays(r) ? { ...r, value: '*' } : r));
  const waits = daemonWaits(d.stop);

  const exposed = risky(whole);
  /** Those ports are for this computer only from now on. */
  const closeExposed = () => change({ ports: whole.ports.map((p) => (exposed.includes(p) ? { ...p, reach: 'here' } : p)) });

  const clear = () => {
    setD(EMPTY_DOCKER);
    setHowOnly('keep');
    setNotes([]);
    setOpen({});
    setTried(false);
    setMoved(false);
  };
  const add = useAdd({
    target, openState, empty: start, keepTyped: true,
    onAdded: async (key) => {
      clear();
      await onAdded(key);
    },
    // While this form's own checks find something there is no line, so useAdd marks its fields too and sends nothing.
    complete: (f, adv) => {
      const keep = f.mode === 'keep';
      return {
        ...f,
        name: keep ? name : own,
        command: problemsOf(whole, known(adv.env), listening, used).length ? ''
          // The daemon ends a single run after its own time, whatever is asked here, and never starts it again.
          : keptOf(keep ? whole : { ...whole, stop: '' }, adv.env.map((r) => r.name), { again: keep && f.policy !== 'false' }),
        ...(door ? { ports: 'one' as const, port: door.host.trim() } : { ports: 'none' as const, port: '' }),
        ...(waits ? { stopWait: waits } : {}),
      };
    },
  });

  /** The variables an edit begins with stand as rows without a value. */
  const seeded = useRef(false);
  useEffect(() => {
    if (!first || seeded.current) return;
    seeded.current = true;
    add.setEnv(first.env.map((key) => ({ id: add.envNext.current++, key, value: '' })));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as the form is first drawn
  }, []);

  const vars = known(add.env.map((r) => ({ name: r.key, value: r.value })));
  const problems = problemsOf(whole, vars, listening, used);
  const change = (p: Partial<DockerForm>) => {
    if (add.busy) return;
    setD((was) => ({ ...was, ...p }));
    setMoved(false);
    add.setShown(null);
  };
  const setHow = (h: How) => {
    if (add.busy) return;
    setHowOnly(h);
    if (h !== 'terminal') add.setForm((f) => withMode(f, h, add.policyTouched));
    add.setShown(null);
  };
  /** One variable by its name: its row is changed, or made. */
  const setVar = (key: string, value: string) => {
    if (add.busy) return;
    add.setEnv((rows) => (rows.some((r) => r.key === key) ? rows.map((r) => (r.key === key ? { ...r, value } : r)) : [...rows, { id: add.envNext.current++, key, value }]));
    add.setShown(null);
  };
  /** A whole `docker run` line fills the form in place of what stood there. False: it could not be read. */
  const paste = (text: string): boolean => {
    const got = parseRun(text);
    if (!got || add.busy) return false;
    // An edited program keeps its name: a new one would leave its data behind.
    setD(first ? { ...got.form, name: d.name } : got.form);
    setNotes(got.notes);
    setTried(false);
    setMoved(false);
    setHow('keep');
    add.setEnv(got.env.map((e) => ({ id: add.envNext.current++, key: e.name, value: e.value })));
    if (got.restart) {
      add.setPolicyTouched(true);
      add.set('policy')(got.restart === 'always' ? 'true' : got.restart === 'failure' ? 'unexpected' : 'false');
    }
    return true;
  };

  const go = () => {
    setTried(true);
    // A missing password has its field above the folds.
    const wrong = [...problems.filter((p) => p.code !== 'need').map((p) => p.part), ...(add.advProblems.length ? ['vars' as const] : []), ...(add.problems.some((p) => p.field === 'name') ? ['more' as const] : [])];
    if (wrong.length) setOpen((o) => ({ ...o, ...Object.fromEntries(wrong.map((p) => [p, true])) }));
    if (!edit) {
      void add.send();
      return;
    }
    if (problems.length || add.problems.length) return;
    edit.save({
      name, command: add.form.command, policy: add.typed.policy, boot: add.typed.boot, port: door ? Number(door.host.trim()) : null, stopWait: waits,
      env: add.env.filter((r) => r.key.trim()).map((r) => ({ name: r.key.trim(), value: stays({ name: r.key, value: r.value }) ? null : r.value })),
    });
  };
  // The press asks the computer first, and goes on in the render that has its answer.
  const line = commandOf(whole, []);
  const [asking, setAsking] = useState(false);
  const [answered, setAnswered] = useState<string | null>(null);
  const cid = target?.container.id;
  const send = () => {
    // Its ports and the folders it keeps data in are not known yet: started now, its data would be lost.
    if (read.state === 'reading' || asking || add.busy) return;
    setMoved(false);
    // What is wrong already is said at once.
    if (problems.length || !target) {
      go();
      return;
    }
    setAsking(true);
    const at = `${cid}\n${line}`;
    void look().then(() => {
      setAsking(false);
      setAnswered(at);
    });
  };
  useEffect(() => {
    if (answered === null) return;
    setAnswered(null);
    if (!on || answered.slice(0, answered.indexOf('\n')) !== cid) return;
    // The form had chosen a port or a name that is in use by now, and chose another one: that is looked at first.
    if (off || answered !== `${cid}\n${line}`) setMoved(true);
    else go();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per answer, with what the form says by then
  }, [answered]);

  // Folders the image keeps data in that no row covers: what is in them is gone when it stops.
  const lost = uncovered(facts?.folders ?? [], whole.folders, d.extra);
  const keepData = () => change({ folders: [...whole.folders, ...suggestedFolders({ ports: [], folders: lost }, name, whole.folders.map((v) => v.from)).map((v, i) => ({ ...v, id: 1000 + i + whole.folders.length }))] });

  const dirty = first
    ? JSON.stringify(d) !== JSON.stringify(first.form) || add.typed.policy !== first.policy || add.typed.boot !== first.boot
      || add.env.some((r) => r.value !== '' || (r.key !== '' && !first.env.includes(r.key))) || (seeded.current && first.env.some((n) => !add.env.some((r) => r.key === n)))
    : add.dirty || JSON.stringify(d) !== JSON.stringify(EMPTY_DOCKER) || how !== 'keep';
  return {
    add, d, whole, how, setHow, change, notes, dropNotes: () => setNotes([]), paste, send, clear, open, setOpen, tried, problems, read, here, off, again, vars, setVar, door, who,
    listening, imagePorts: facts?.ports ?? [], lost, keepData, exposed, closeExposed, others, old, moved, asking, stored: first?.env ?? null, dirty,
  };
}

export type Docker = ReturnType<typeof useDocker>;
