// What a finished card has to show: the address of the thing itself, else a page or a picture among its files, else a text, else
// nothing, and then the card is smaller. Never a stand-in. Pure: no React, no request.
import type { FileContent, Outcome, OutcomeFile } from './types';

/** `n`: the place of the file in the list, which is part of its address. */
export type ThingAt = { is: 'link'; url: string } | { is: 'file'; n: number; file: OutcomeFile };

/** The rights of a page at its own address, opened: those of the kit's frame of a web page (kit/widgets/WebFrame.pure.ts, which the kit
 *  does not hand out). It can never lead the Hub away. */
export const WEB_RIGHTS = 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox';
/** Small on a card it is only looked at: it draws itself, and nothing more. */
export const LOOK_RIGHTS = 'allow-scripts allow-same-origin';

/** Whether this address may stand in a frame of the Hub's page: never one of the Hub itself, for a frame has the rights of its own
 *  address, and never an open one inside a protected page, which the browser would leave empty. */
export function mayFrame(link: string, hub: string): boolean {
  if (!URL.canParse(link) || !URL.canParse(hub)) return false;
  const [there, here] = [new URL(link), new URL(hub)];
  return there.origin !== here.origin && (there.protocol === 'https:' || here.protocol === 'http:');
}

/** `hub`: the origin of the Hub's own page. */
export function thingAt({ link, linkAnswers, files }: Outcome, hub: string): ThingAt | null {
  if (linkAnswers === 'yes' && mayFrame(link, hub)) return { is: 'link', url: link };
  const place = (kinds: readonly OutcomeFile['kind'][]): number => files.findIndex((f) => f.change !== 'deleted' && kinds.includes(f.kind));
  const n = [place(['page', 'picture']), place(['text'])].find((x) => x >= 0);
  return n === undefined ? null : { is: 'file', n, file: files[n]! };
}

/** The files of a finished thing, by the names they have in the Bot's folder: two of them, and "…" for more. '' where it has an address,
 *  for that is where it is, or where no file is left of it. */
export function whereOf({ link, files }: Outcome): string {
  if (link !== '') return '';
  const there = files.filter((f) => f.change !== 'deleted').map((f) => f.path);
  return [...there.slice(0, 2), ...(there.length > 2 ? ['…'] : [])].join(', ');
}

/** The address as a button that opens a tab of its own: where it answers, or nobody knows. */
export const linkOf = ({ link, linkAnswers }: Outcome): string => (linkAnswers === 'no' ? '' : link);

const TYPES: Record<string, string> = { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
/** A picture as an address of its own, for an <img>: a drawing in it cannot run anything there. '': no picture this page knows. */
export function pictureOf({ path, encoding, content }: FileContent): string {
  const type = TYPES[path.slice(path.lastIndexOf('.') + 1).toLowerCase()];
  if (!type || content === '') return '';
  return encoding === 'base64' ? `data:${type};base64,${content.replace(/\s/g, '')}` : `data:${type};charset=utf-8,${encodeURIComponent(content)}`;
}
