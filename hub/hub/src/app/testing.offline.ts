// Page tests: a press made without a connection. What it asks for is refused at once and never goes out by itself later:
// a read before a send that waits for the connection would carry the send out when it is back, long after the press.
import { onlineManager } from '@tanstack/react-query';
import { act } from '@testing-library/react';

const pass = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });

/** Presses without a connection, looks at what the page says then, and lets the connection come back with time for whatever
 *  waited for it to go out. Answers what `look` saw; the test counts its own sends afterwards. */
export async function pressOffline<T>(press: () => Promise<unknown>, look: () => T): Promise<T> {
  act(() => onlineManager.setOnline(false));
  try {
    await press();
    await pass(300);
    return look();
  } finally {
    act(() => onlineManager.setOnline(true));
    await pass(1500);
  }
}
