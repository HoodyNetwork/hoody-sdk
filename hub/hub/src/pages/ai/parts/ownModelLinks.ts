// A chat of another computer than the top bar's: every way its transcript offers to the models page (Models & keys, which acts
// on the top bar's computer) goes to this chat's own model switch instead (`modelHref`: the chat, Details → Session → Model,
// labelled Switch model), or is left out when there is none. That is a failure's "Open AI models", a saved explanation's, and a
// provider-credit line's Models & keys (that line keeps its words and offers Switch model alone); a Hoody AI credit line keeps
// Upgrade (the account's, any computer) and switches the model on this chat. The same array while no block has such a link.
import type { ConvBlock } from '@kit';
import { links } from '../links';

export function ownModelLinks(blocks: readonly ConvBlock[], modelHref: string, switchLabel: string): readonly ConvBlock[] {
  const own = (l: { label: string; href: string }) => (l.href !== links.list ? l : modelHref ? { label: switchLabel, href: modelHref } : null);
  let changed = false;
  const out = blocks.map((b): ConvBlock => {
    if (b.k === 'line' && b.credit && 'modelsHref' in b.credit) {
      changed = true;
      const { credit, ...rest } = b;
      const to = own({ label: switchLabel, href: credit.switchHref });
      return to ? { ...rest, link: to } : rest;
    }
    if (b.k === 'line' && b.credit && b.credit.switchHref === links.list) {
      changed = true;
      const { credit, ...rest } = b;
      return modelHref ? { ...rest, credit: { ...credit, switchHref: modelHref } } : rest;
    }
    if (b.k === 'line' && b.link && b.link.href === links.list) {
      changed = true;
      const { link, ...rest } = b;
      const to = own(link);
      return to ? { ...rest, link: to } : rest;
    }
    if (b.k === 'line' && b.ways) {
      // A refusal's ways: the model on this chat, the provider's own page, and a key or a sign-in where the way names the chat's own
      // computer (its press shows that one first). Another Hub page acts on the top bar's computer.
      changed = true;
      const { ways, ...rest } = b;
      const mine = ways.flatMap((w) => (w.model ? (modelHref ? [{ ...w, href: modelHref }] : []) : w.on || !w.href.startsWith('/') ? [w] : []));
      return mine.length ? { ...rest, ways: mine } : rest;
    }
    if (b.k === 'reply' && b.explanation?.link && b.explanation.link.href === links.list) {
      changed = true;
      const { link, ...words } = b.explanation;
      const to = own(link);
      return { ...b, explanation: to ? { ...words, link: to } : words };
    }
    return b;
  });
  return changed ? out : blocks;
}
