// The computer a new note goes to, chosen in the Hub's one dropdown (kit pick). The terminal has its own: NoteComputer.term.tsx.
import { listedChoice, useShellData } from '@kit';
import { ComputerPick } from '@kit/pick';
import type { Computer } from '../types';
import { sampleColour } from './sampleColour';
import s from './desk.module.css';

export function NoteComputer({ label, value, computers, onChange }: { label: string; value: string; computers: readonly Computer[]; onChange: (id: string) => void }) {
  const shell = useShellData();
  return (
    <div className={s.field}>
      <span aria-hidden="true">{label}</span>
      <ComputerPick
        label={label}
        value={value}
        onChange={onChange}
        computers={computers.map((c) => { const own = shell.computers.find((x) => x.id === c.id); const color = own?.color ?? c.color ?? sampleColour(c.name); return { ...(own ? listedChoice(own) : { id: c.id, name: c.name }), ...(color ? { color } : {}) }; })}
      />
    </div>
  );
}
