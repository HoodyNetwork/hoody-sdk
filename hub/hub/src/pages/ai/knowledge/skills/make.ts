// A skill the person writes here: its two requests (routes.ts create, write) and what they prove. Pure, but for the hooks at the end.
//
// The agent makes a skill in two steps: POST /skills makes the folder with a placeholder SKILL.md, PUT /skills/source writes the
// text over exactly that placeholder (`base_gen`). Each is sent once.
//   - A lost create stays held: a name in the list cannot say which request made it. The person looks at the list and stops tracking.
//   - A lost write is proved by a fresh list that shows that folder with the description sent (the placeholder has another).
// A skill made here has no install record, so it needs no trust.
import { api, coreSource, isRecord, useRunner, type HeldChange, type Route, type SourceTable } from '@core';
import { useCallback } from 'react';
import { SHOWN_IN, skillsTable, type SkillsAt } from './data';
import type { SkillList } from './logic';
import { skillRoutes } from './routes';

export const SKILL_CREATE_LOCK = 'agent.skill_create';
export const SKILL_WRITE_LOCK = 'agent.skill_write';

/** What the form holds. */
export interface SkillDraft { name: string; about: string; text: string }
export const blankSkill = (name = ''): SkillDraft => ({ name, about: '', text: '' });

/** The names the form takes: small letters, digits, - and _, as an agent's own name. The "/" list reads the whole name as one word. */
export const skillNameOk = (name: string): boolean => /^[a-z0-9][a-z0-9_-]{0,63}$/.test(name);
/** The words typed after "/" as a name: in small letters, the rest as typed (the form says what does not fit). */
export const skillNameFrom = (typed: string): string => typed.trim().replace(/^\/+/, '').toLowerCase();

/** The description as one line: a header field holds no line break. */
export const aboutLine = (about: string): string => about.replace(/\s+/g, ' ').trim();
/** The placeholder the agent writes as a new skill's description. */
const PLACEHOLDER = 'TODO';

/** The whole SKILL.md. Both header values are quoted (a JSON string is a YAML string), so a name like `123` stays a text. */
export function skillFile(d: SkillDraft): string {
  return `---\nname: ${JSON.stringify(d.name)}\ndescription: ${JSON.stringify(aboutLine(d.about))}\n---\n\n${d.text.trim()}\n`;
}

/** Where a new skill lies, as the create's answer says it. */
export interface MadeAt { rootDir: string; relDir: string }
/** The create's answer: its folder, of the name asked for; null for anything else (then nobody knows what was made). */
export function madeOf(raw: unknown, name: string): MadeAt | null {
  if (!isRecord(raw) || typeof raw.root_dir !== 'string' || !raw.root_dir.startsWith('/') || raw.rel_dir !== name) return null;
  return { rootDir: raw.root_dir, relDir: name };
}
export const dirOf = (m: MadeAt): string => `${m.rootDir.replace(/\/+$/, '')}/${m.relDir}`;

/** A read of SKILL.md for a write: the token of exactly those bytes; null for an answer without one. */
export function genOf(raw: unknown): number | null {
  return isRecord(raw) && typeof raw.content === 'string' && typeof raw.gen === 'number' && Number.isSafeInteger(raw.gen) && raw.gen > 0 ? raw.gen : null;
}
export async function readGen(at: SkillsAt, m: MadeAt): Promise<number | null> {
  return genOf(await api(skillRoutes.source as Route, { target: at.target, realm: at.realm, query: { root_dir: m.rootDir, rel_dir: m.relDir } }));
}

export interface CreateVars extends SkillsAt { name: string }
export interface WriteVars extends SkillsAt { made: MadeAt; content: string; about: string; gen: number }
interface WriteIdentity { computer: string; realm: string; dir: string; about: string }

/** The lost write landed: a list of its computer and realm shows its folder with the description sent. */
export function writeProved(identity: unknown, answers: readonly (readonly unknown[])[]): 'applied' | undefined {
  const i = (isRecord(identity) ? identity : {}) as Partial<WriteIdentity>;
  if (typeof i.dir !== 'string' || typeof i.about !== 'string' || i.about === '' || i.about === PLACEHOLDER) return undefined;
  for (const group of answers) {
    for (const a of group) {
      const l = a as Partial<SkillList> | null;
      if (!l || !Array.isArray(l.items) || l.computer !== i.computer || l.realm !== i.realm) continue;
      if (l.items.some((r) => r.id === i.dir && r.state !== 'broken' && r.description === i.about)) return 'applied';
    }
  }
  return undefined;
}

const table: SourceTable = {
  reads: skillsTable.reads,
  changes: {
    create: {
      route: skillRoutes.create,
      input: (v: CreateVars) => ({ target: v.target, realm: v.realm, body: { name: v.name } }),
      reads: SHOWN_IN,
      explicitRealm: true,
      lock: SKILL_CREATE_LOCK,
      lockKey: (v: CreateVars) => ({ computer: v.target.container.id, name: v.name }),
      identity: (v: CreateVars) => ({ computer: v.target.container.id, realm: v.realm, name: v.name }),
      settles: (raw, v: CreateVars) => madeOf(raw, v.name) !== null,
      select: (raw, v: CreateVars) => madeOf(raw, v.name),
    },
    write: {
      route: skillRoutes.write,
      input: (v: WriteVars) => ({ target: v.target, realm: v.realm, body: { root_dir: v.made.rootDir, rel_dir: v.made.relDir, content: v.content, base_gen: v.gen } }),
      reads: SHOWN_IN,
      explicitRealm: true,
      lock: SKILL_WRITE_LOCK,
      lockKey: (v: WriteVars) => ({ computer: v.target.container.id, dir: dirOf(v.made) }),
      identity: (v: WriteVars): WriteIdentity => ({ computer: v.target.container.id, realm: v.realm, dir: dirOf(v.made), about: v.about }),
      select: () => undefined,
      proves: writeProved,
    },
  },
};
const source = coreSource('ai-skills', table);

/** The create of one name: sent once, its unknown outcome held (only this name's, on this computer). */
export function useCreateSkill(at: SkillsAt, name: string) {
  const m = source.useMutation<MadeAt | null, CreateVars>('create');
  const computer = at.target.container.id;
  const pick = useCallback((i: Record<string, unknown>) => i.computer === computer && i.name === name, [computer, name]);
  const heldBy = useCallback((h: HeldChange) => source.heldBy('create', h), []);
  const vars = useCallback((i: Record<string, unknown>): CreateVars => ({ target: at.target, realm: String(i.realm ?? ''), name: String(i.name ?? '') }), [at]);
  return useRunner<CreateVars>(m, { lock: SKILL_CREATE_LOCK, pick, vars, heldBy });
}

/** The write of one new skill's text: sent once, its unknown outcome held (only this folder's, on this computer). */
export function useWriteSkill(at: SkillsAt, made: MadeAt | null) {
  const m = source.useMutation<unknown, WriteVars>('write');
  const computer = at.target.container.id;
  const dir = made ? dirOf(made) : '';
  const pick = useCallback((i: Record<string, unknown>) => i.computer === computer && i.dir === dir, [computer, dir]);
  const heldBy = useCallback((h: HeldChange) => source.heldBy('write', h), []);
  const vars = useCallback((i: Record<string, unknown>): WriteVars => ({
    target: at.target, realm: String(i.realm ?? ''), made: made ?? { rootDir: '', relDir: '' }, content: '', about: String(i.about ?? ''), gen: 0,
  }), [at, made]);
  return useRunner<WriteVars>(m, { lock: SKILL_WRITE_LOCK, pick, vars, heldBy });
}
