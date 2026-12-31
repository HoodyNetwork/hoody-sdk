// Which of several requests the one card shows (SessionView `oneCard`). Pure: it picks what is drawn, and answers nothing.
// The card in view stays while its request is there, also when others come or go around it, and while its answer is on its way or has no
// outcome yet. Once it is gone, the next one that waits takes its place. Only the person goes to another one before that.

/** The request in view, and where it stood. `asked`: the host's last wish that was followed. */
export interface GateTurn { readonly id: string; readonly n: number; readonly asked: object | null }

export const FIRST_TURN: GateTurn = { id: '', n: 0, asked: null };

export interface TurnGate { readonly id: string; /** The person has not answered it. */ readonly waits: boolean }

/** The turn for these requests; the same object while nothing changes. `ask`: the host wants this one in view (Show in Details). */
export function gateTurn(gates: readonly TurnGate[], was: GateTurn, ask: { readonly id: string } | null = null): GateTurn {
  if (gates.length === 0) return was.id === '' && was.n === 0 ? was : { ...FIRST_TURN, asked: was.asked };
  const wish = ask !== null && ask !== was.asked ? gates.findIndex((g) => g.id === ask.id) : -1;
  const asked = ask ?? was.asked;
  const still = gates.findIndex((g) => g.id === was.id);
  let n = wish >= 0 ? wish : still;
  if (n < 0) {
    const after = gates.findIndex((g, i) => i >= was.n && g.waits);
    n = after >= 0 ? after : gates.findIndex((g) => g.waits);
    if (n < 0) n = Math.min(was.n, gates.length - 1);
  }
  const id = (gates[n] as TurnGate).id;
  return id === was.id && n === was.n && asked === was.asked ? was : { id, n, asked };
}

/** One further, or one back; round at the ends. */
export function gateBeside(gates: readonly TurnGate[], was: GateTurn, step: 1 | -1): GateTurn {
  if (gates.length === 0) return was;
  const n = (was.n + step + gates.length) % gates.length;
  return { ...was, id: (gates[n] as TurnGate).id, n };
}
