// PathMark: a Linux path in a reply (md.ts `path`, paths.ts) or anywhere a path of the chat's computer stands, drawn as written and
// pressable: a thin line under it, stronger on hover and focus with a hint. A press (click, Enter or Space), a right-click or the
// ContextMenu key (Shift+F10 too) opens the one menu of a path (kit/path/pathMenu.ts) at it. Nothing runs, opens or reads without a
// choice from that menu; while the path is checked on its computer, or when that can't answer, Copy path stands alone and says so.
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useButton } from 'react-aria';
import { cx } from '../controls/Button';
import { TextButton } from '../controls/Link';
import { useGo } from '../nav';
import { ActionMenu } from '../overlays/Overlays';
import { LinkAsk } from '../path/LinkAsk';
import { PathProbe, usePathMenu } from './pathActions';
import { ChatLinkHost, type ChatHost, type HostComputer } from './linkHost';
import s from './Conversation.module.css';

export { pressable } from './pathActions';

export interface PathMarkProps {
  /** The path as written; with its `:line[:col]` unless `exact`. */
  target: string;
  code?: boolean;
  /** A path the Hub was given: whole, whatever its name holds. */
  exact?: boolean;
  /** What is drawn in its place (its name alone, a shortened path); the menu and its name keep the whole path. */
  children?: ReactNode;
  /** The menu's own ⋯ and no words: beside a row that already shows the path and has a press of its own. */
  dots?: boolean;
  /** Among a reply's words: it flows and breaks as the words it stood as while the reply was written (`.pathFlow`). */
  flow?: boolean;
}

export function PathMark({ target, code, exact, children, dots, flow }: PathMarkProps) {
  const m = usePathMenu(target, exact);
  const { setOpen } = m;
  // The right-click and the menu key reach the path's own button (the one focusable thing here), listened for on its wrapper.
  const wrap = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      // A row around it may have a menu of its own.
      e.stopPropagation();
      setOpen(true);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
        e.preventDefault();
        e.stopPropagation();
        setOpen(true);
      }
    };
    el.addEventListener('contextmenu', onContextMenu);
    el.addEventListener('keydown', onKeyDown);
    return () => {
      el.removeEventListener('contextmenu', onContextMenu);
      el.removeEventListener('keydown', onKeyDown);
    };
  }, [setOpen]);
  const words = code ? <code className={s.icode}>{children ?? target}</code> : children ?? target;
  const label = children !== undefined ? { 'aria-label': target } : {};
  const trigger = flow ? <PathWord {...label}>{words}</PathWord> : <TextButton literal className={s.pathOpen} {...label}>{words}</TextButton>;
  return (
    <span ref={wrap} className={s.pathMark} translate="no" title={m.open || dots ? undefined : m.hint}>
      {m.probe && <PathProbe key={m.probe.at} {...m.probe} />}
      <ActionMenu items={m.items} about={m.about} label={m.label} {...(dots ? { size: 'sm' as const } : { trigger, placement: 'bottom start' as const })} isOpen={m.open} onOpenChange={setOpen} />
      {m.asks && <LinkAsk {...m.asks} />}
    </span>
  );
}

/** The path as a button that breaks and flows as the words around it do: a <button> is always a box of its own, and the sentence after a
 *  long path went on under that box instead of behind its last letter. */
function PathWord({ children, ...rest }: { children: ReactNode; 'aria-label'?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const { buttonProps } = useButton({ ...rest, elementType: 'span' }, ref);
  return <span {...buttonProps} ref={ref} className={cx(s.pathOpen, s.pathFlow, s.pathWord)}>{children}</span>;
}

/** A path outside a chat (a log line, a program's folder): the same menu, for the computer it lies on. `realm`: the one that computer
 *  is shown in. */
export function PathOn({ computer, realm, boardAdd, ...path }: PathMarkProps & { computer: HostComputer | null; realm: string; boardAdd?: ChatHost['boardAdd'] }) {
  const go = useGo();
  const id = computer?.id, project = computer?.project, name = computer?.name, server = computer?.server;
  const chat = useMemo(() => (id && project ? { id, project, name: name ?? '', ...(server ? { server } : {}) } : null), [id, project, name, server]);
  return <ChatLinkHost value={{ chat, realm, openHub: go, boardAdd }}><PathMark {...path} /></ChatLinkHost>;
}
