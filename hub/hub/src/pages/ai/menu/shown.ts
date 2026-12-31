// What the menu's panel shows, for the pages beside it: AI's places (Agents, Knowledge, Settings), and which open Bot stands there
// with its places. The page then has no row for them; with a folded menu, on a phone or in a Hub without that panel it has.
import { useEffect, useState, useSyncExternalStore } from 'react';

/** The menu's list loads after the page: for this long it is taken to be there, so the row does not come and go. */
const LOADS_MS = 2500;
/** A Bot's page has read whether there is a Feed by then. */
const FEED_READ_MS = 8000;

function told<T>() {
  let value: T | undefined;
  const heard = new Set<() => void>();
  return {
    get: () => value,
    set: (next: T) => { if (value !== next) { value = next; heard.forEach((fn) => fn()); } },
    listen: (fn: () => void) => { heard.add(fn); return () => { heard.delete(fn); }; },
  };
}
const places = told<boolean>();
const bot = told<string | null>();
const feed = told<ReadonlySet<string>>();

function useLate(): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setLate(true), LOADS_MS);
    return () => clearTimeout(id);
  }, []);
  return late;
}

/** Called by what draws AI's places in the menu, for as long as they are drawn. */
export function useTellPlaces(): void {
  useEffect(() => { places.set(true); return () => places.set(false); }, []);
}

/** Called by the menu's list: the Bot (its key) whose places it shows now, or null. */
export function useTellShown(key: string | null): void {
  useEffect(() => { bot.set(key); }, [key]);
  useEffect(() => () => bot.set(null), []);
}

/** Called by the open Bot's page, which alone knows it: whether this Bot (its key) has a Feed. The answer stays when the page goes, so
 *  the row still stands while one of the Bot's agents is open. A page that has just opened says "no" until it has read: that counts late. */
export function useTellFeed(key: string, has: boolean): void {
  useEffect(() => {
    const known = feed.get();
    if (has) { if (!known?.has(key)) feed.set(new Set(known).add(key)); return; }
    if (!known?.has(key)) return;
    const id = setTimeout(() => feed.set(new Set([...feed.get() ?? []].filter((k) => k !== key))), FEED_READ_MS);
    return () => clearTimeout(id);
  }, [key, has]);
}

export function useHasFeed(key: string): boolean {
  return !!useSyncExternalStore(feed.listen, feed.get, feed.get)?.has(key);
}

export function usePlacesInMenu(): boolean {
  const now = useSyncExternalStore(places.listen, places.get, places.get);
  const late = useLate();
  return now ?? !late;
}

export function useInMenu(key: string): boolean {
  const now = useSyncExternalStore(bot.listen, bot.get, bot.get);
  const late = useLate();
  return now === undefined ? !late : now === key;
}
