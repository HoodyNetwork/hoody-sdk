// A spec sheet in the terminal: its name, what is wrong with its step, then the kit's own sheet of facts.
import { Button, LinkButton } from '../controls/Button';
import { Facts } from '../data/Display';
import type * as Web from './SpecSheet';

export type { SpecFact, SpecProblem } from './SpecSheet';

/** Terminal SpecSheet — name, problems with their steps, facts, notes. */
export const SpecSheet: typeof Web.SpecSheet = ({ title, about, problems = [], facts, notes = [] }) => (
  <>
    {title}
    {about}
    {problems.map((p) => (
      <div key={p.id}>
        <strong>{p.title}</strong>
        {p.line ? <span>{p.line}</span> : null}
        {p.step ? p.step.href ? <LinkButton href={p.step.href}>{p.step.label}</LinkButton> : <Button onPress={p.step.onPress}>{p.step.label}</Button> : null}
      </div>
    ))}
    <Facts layout="spec" columns={1} items={facts.map((f) => ({ label: f.label, value: f.before ? `${f.before} ${f.value}` : f.value }))} />
    {notes.map((n) => <span key={n}>{n}</span>)}
  </>
);
