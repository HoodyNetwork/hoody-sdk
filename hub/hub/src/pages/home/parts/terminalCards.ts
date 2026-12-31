// The overview of AI & Bots in a terminal: under what waits and the line to ask stand the Bots and the open computer. Every other card
// of the Hub starts put away, since the menu beside the page leads to the same pages; Customize shows it again, and what the person
// has arranged wins (logic.ts arrange). A card the person added (a web page's) always shows.
import type { ThemeCards } from './arrangement';
import { widgetKey } from '../logic';

const FIRST: readonly string[] = [widgetKey('bots', 'bots'), widgetKey('computers', 'your-computer')];
/** The cards of the Hub's own pages that start put away: home's own (contributions.tsx homeCards) and other pages' (their manifests). */
const AWAY: readonly string[] = [
  widgetKey('home', 'actions'), widgetKey('home', 'realms'), widgetKey('home', 'keys'),
  widgetKey('billing', 'billing'), widgetKey('notifications', 'notifications'), widgetKey('mail', 'mail'), widgetKey('feed', 'next'),
];

/** `keys`: the cards there are now, in their usual order. */
export function terminalCards(keys: readonly string[]): ThemeCards {
  return { order: [...FIRST.filter((k) => keys.includes(k)), ...keys.filter((k) => !FIRST.includes(k))], off: new Set(AWAY) };
}
