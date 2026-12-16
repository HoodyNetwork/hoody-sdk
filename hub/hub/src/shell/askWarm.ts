// Idle loading, pointer and keyboard intent share the same panel import.
import { AskPanel } from '../ask';

/** Warm the dock if present. A failed preload leaves the next open free to retry. */
export function warmAsk(): void {
  try {
    void AskPanel.preload?.().catch(() => undefined);
  } catch {
    /* no panel to warm */
  }
}
