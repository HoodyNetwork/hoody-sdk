// The key list is judged at a time that moves at the next expiry: a key open across its expiry turns
// expired with no refetch, and nothing ticks while no key is about to expire.
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextExpiry, useExpiryNow } from "./data";
import { endsBucket, normToken, SOON_MS } from "./logic";
import type { RawToken } from "./types";

const T0 = Date.UTC(2026, 10, 23, 12);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => vi.useRealTimers());

describe("useExpiryNow", () => {
  it("the next expiry ahead, none when all are past or unset", () => {
    const iso = (ms: number) => new Date(ms).toISOString();
    expect(nextExpiry([{ expires_at: iso(T0 + 5000) }, { expires_at: iso(T0 + 2000) }, { expires_at: null }, {}], T0)).toBe(T0 + 2000);
    expect(nextExpiry([{ expires_at: iso(T0 - 1) }, { expires_at: "not a date" }], T0)).toBeNull();
    // A key further out than the Soon window: its first boundary is entering Soon.
    expect(nextExpiry([{ expires_at: iso(T0 + SOON_MS + 5000) }], T0)).toBe(T0 + 5000);
  });

  it("a key crossing into the Soon window moves to Soon without a new read", () => {
    const rows: RawToken[] = [{ id: "a".repeat(24), alias: "ci", is_enabled: true, expires_at: new Date(T0 + SOON_MS + 60_000).toISOString() } as RawToken];
    const h = renderHook(() => {
      const now = useExpiryNow(rows);
      return endsBucket(normToken(rows[0]!, null, now), now);
    });
    expect(h.result.current).toBe("later");
    act(() => {
      vi.advanceTimersByTime(60_001);
    });
    expect(h.result.current).toBe("soon");
  });

  it("a key open across its expiry turns expired without a new read", () => {
    const rows: RawToken[] = [{ id: "a".repeat(24), alias: "ci", is_enabled: true, expires_at: new Date(T0 + 60_000).toISOString() } as RawToken];
    const h = renderHook(() => normToken(rows[0]!, null, useExpiryNow(rows)).state);
    expect(h.result.current).toBe("active");
    act(() => {
      vi.advanceTimersByTime(60_001);
    });
    expect(h.result.current).toBe("expired");
  });

  it("sets no timer when no key expires ahead", () => {
    renderHook(() => useExpiryNow([{ expires_at: null }]));
    expect(vi.getTimerCount()).toBe(0);
  });
});
