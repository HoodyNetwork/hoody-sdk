// A question before a step lists what the agent sent with it by the agent's own names. Two of them only say why it wants the step
// ("reason", "reason_to_use_instead_of_edit_file_tool"): these rows are called "Why". Every other name stands as it was sent.
// The card lifts a plain `reason` out of the list (gateWhy.ts); it is a row only where something in it is hidden.
const WHY: ReadonlySet<string> = new Set(['reason', 'reason_to_use_instead_of_edit_file_tool']);

export const saysWhy = (name: string): boolean => WHY.has(name);
