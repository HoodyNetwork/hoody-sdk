// The shell reads Ask activity at boot. Register the engine providers before the
// first render and fetch the conversation panel on intent or first open.
export { AskPanel } from './dockLoad';
export { useAskWaiting, useOpenGates, useAskActivityLabel, focusAsk, askHasFocus } from './dockState';

let engine: Promise<void> | null = null;
/** Loads Ask's engines and registers their providers (once; a failed load may be tried again). Started as this module loads. */
export function askEngineReady(): Promise<void> {
  return (engine ??= import('./engineBoot').then(
    () => undefined,
    (e: unknown) => {
      engine = null;
      throw e;
    },
  ));
}
askEngineReady().catch(() => undefined);
