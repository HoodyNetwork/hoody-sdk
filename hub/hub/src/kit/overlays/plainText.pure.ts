// The parts whose shown words are their `name` and not their children (a computer's name, ComputerLink): plainText reads the name
// there, so a control named by a label that holds one keeps its whole name. The part enters itself; an icon's `name` is no word.
export const saysItsName = new WeakSet<object>();
