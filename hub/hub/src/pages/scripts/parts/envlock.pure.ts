/** The variables a Check keeps for an env update: its lock fields (computer, path and scope, which the env update's lock key
 *  reads), never a value. Without the scope, core's completion would compare another lock and refuse it. */
export const envLockVars = (v: { compId: string; path: string; scope: string }) => ({ compId: v.compId, path: v.path, scope: v.scope });
