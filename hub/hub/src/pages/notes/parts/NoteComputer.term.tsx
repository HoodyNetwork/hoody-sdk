// NoteComputer in the terminal: the kit's list of computers.
import { ComputerPicker, PickerField, listedChoice, useShellData } from '@kit';
import type { Computer } from '../types';

export function NoteComputer({ label, value, computers, onChange }: { label: string; value: string; computers: readonly Computer[]; onChange: (id: string) => void }) {
  const shell = useShellData();
  return (
    <PickerField label={label}>
      <ComputerPicker label={label} value={value} computers={computers.map((c) => { const own = shell.computers.find((x) => x.id === c.id); return own ? listedChoice(own) : { id: c.id, name: c.name, ...(c.color ? { color: c.color } : {}) }; })} onChange={(id) => { if (id) onChange(id); }} />
    </PickerField>
  );
}
