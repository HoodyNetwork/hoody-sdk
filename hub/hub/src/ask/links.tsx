// Ask's links to other pages. Each one goes through the shell's page links (usePageLink/followPageLink): a page
// this load serves is a router link that keeps a place plainly under it (placeUnder), and a page it hides has no
// link, so its link draws nothing (there is no classic Hub to fall back to).
import { useEffect, useRef, type ReactNode } from 'react';
import { useRouter } from '@tanstack/react-router';
import { Button, Link, LinkButton, TextButton, followPageLink, useAskDock, useGo, usePageLink } from '@kit';
import { phoneNow } from '@kit/ask.web';
import { placeUnder } from '@shell/pageLinks';
import { chatLink, links as aiLinks, type ChatRef } from '../pages/ai/links';
import { useTermSheet } from './dockHead';

export type AskPage = 'computers' | 'ai' | 'guide';

/**
 * A function drawing a link to `path` on `page`, or null when the page has nowhere to go. `text` draws a
 * TextButton in every case (for rows of text buttons); otherwise a served page is a Link.
 */
/** `onFollow`: called when the control is pressed, before it goes (a popover holding the link closes itself). `onArrived`: called
 *  once the page changed (a dock covering the page closes then), never when a leave confirmation keeps the person here. */
export function useToPage(): (page: AskPage, path: string, label: string, o?: { variant?: 'inline' | 'nav'; text?: boolean; onFollow?: () => void; onArrived?: () => void }) => ReactNode | null {
  const go = useGo();
  const onArrival = useOnArrival();
  const links = { computers: usePageLink('computers'), ai: usePageLink('ai'), guide: usePageLink('guide') };
  return (page, path, label, o = {}) => {
    const link = links[page];
    if (!link) return null;
    if (link.kind === 'hub') {
      const to = placeUnder(link, path);
      const pressed = () => { o.onFollow?.(); if (o.onArrived) onArrival(to, o.onArrived); };
      return o.text ? <TextButton onPress={() => { pressed(); go(to); }}>{label}</TextButton> : <Link href={to} variant={o.variant} {...(o.onFollow || o.onArrived ? { onPress: pressed } : {})}>{label}</Link>;
    }
    return <TextButton onPress={() => { o.onFollow?.(); o.onArrived?.(); followPageLink(link, go); }}>{label}</TextButton>;
  };
}

/** Where a control going to `path` on `page` leads, for a kit control drawn in place (an actions slot takes a LinkButton
 *  or a Button, not a Link): a router href that keeps the place under a page this load serves, a press that follows
 *  the shell's page link for one it hands off, or null when the page has nowhere to go (as useToPage). */
export function usePageTarget(page: AskPage, path: string): { href: string } | { onPress: () => void } | null {
  const go = useGo();
  const link = usePageLink(page);
  if (!link) return null;
  if (link.kind === 'hub') return { href: placeUnder(link, path) };
  return { onPress: () => followPageLink(link, go) };
}

/** Runs `then` once the shown page is the one `path` names: at once when it already is, else when the page change went through.
 *  A leave confirmation that keeps the person where they are never runs it. A new press replaces the one before. */
export function useOnArrival(): (path: string, then: () => void) => void {
  const router = useRouter({ warn: false });
  const off = useRef<(() => void) | null>(null);
  const end = () => { off.current?.(); off.current = null; };
  useEffect(() => end, []);
  return (path, then) => {
    end();
    if (!router) { then(); return; }
    const to = path.split(/[?#]/)[0];
    const there = () => router.parseLocation(router.history.location).pathname === to;
    if (there()) { then(); return; }
    off.current = router.history.subscribe(() => { if (there()) { end(); then(); } });
  };
}

/** For a link pressed in the dock. A dock that covers the page (a phone's full-screen sheet; a narrow terminal) closes once
 *  the page changed, or the page it opened would stay hidden and inert under it; when the page asks first and the person
 *  stays, the dock stays too. A side pane stays open beside the page. */
export function useLeaveSheet(): { covers: () => boolean; follow: (href: string) => void } {
  const dock = useAskDock();
  // A terminal knows its own sheet: its width in pixels says nothing about how the dock is drawn there (phoneNow is false).
  const termSheet = useTermSheet();
  const onArrival = useOnArrival();
  // Asked at the press: the dock is what it is then, also when the window was resized since it was drawn.
  const covers = () => termSheet || phoneNow();
  return { covers, follow: (href) => { if (covers()) onArrival(href, dock.close); } };
}

/** Follow a served page from an action slot of the dock (useLeaveSheet), using the quieter treatment inside a notice. */
export function ToPageButton({ page, path, label, quiet }: { page: AskPage; path: string; label: string; quiet?: boolean }) {
  const open = usePageTarget(page, path);
  const dock = useAskDock();
  const { covers, follow } = useLeaveSheet();
  if (!open) return null;
  const variant = quiet ? 'ghost' : 'secondary';
  const size = quiet ? 'sm' : 'md';
  return 'href' in open
    ? <LinkButton href={open.href} variant={variant} size={size} onPress={() => follow(open.href)}>{label}</LinkButton>
    : <Button variant={variant} size={size} onPress={() => { if (covers()) dock.close(); open.onPress(); }}>{label}</Button>;
}

/** Opens a chat of the AI tab (the one place a conversation is shown whole). False when this load serves no such page, or the reference
 *  is not one a link may carry: the caller then says where the chat is instead of leaving the person guessing. `onPassed`: called
 *  once THIS navigation has got past every leave confirmation; never when one keeps the person where they are, never for a later one. */
export function useOpenChat(): (ref: ChatRef, onPassed?: () => void) => boolean {
  const go = useGo();
  const link = usePageLink('ai');
  const router = useRouter({ warn: false });
  return (ref, onPassed) => {
    const path = chatLink(ref);
    if (!link || link.kind !== 'hub' || !path) return false;
    // A guard that blocks nothing, after every other guard. The history reads its guards when a navigation starts, so this one,
    // taken off right after `go`, is asked by this navigation alone, and only once the guards before it have let it through.
    const off = onPassed && router ? router.history.block({ blockerFn: () => { onPassed(); return false; }, enableBeforeUnload: false }) : undefined;
    try { go(placeUnder(link, path)); } finally { off?.(); }
    return true;
  };
}

/** Opens the AI tab, whose list shows the unconfirmed forks of the shown computer and realm. False when this load serves no such page. */
export function useShowForks(): () => boolean {
  const go = useGo();
  const link = usePageLink('ai');
  return () => {
    if (!link || link.kind !== 'hub') return false;
    go(placeUnder(link, aiLinks.tab));
    return true;
  };
}
