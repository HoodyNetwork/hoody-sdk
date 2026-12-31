// The page title and its controls share a row. Views and the main table can lend it their controls.
import { Children, Fragment, cloneElement, isValidElement, type Dispatch, type SetStateAction, type ReactNode, type Ref, useCallback, useId, useMemo, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Breadcrumb, Breadcrumbs as AriaBreadcrumbs, Link as AriaLink } from 'react-aria-components';
import { Button, IconButton, LinkButton, type ButtonProps, type IconButtonProps, type LinkButtonProps, cx } from '../controls/Button';
import { chipGlyph } from '../controls/chipGlyph';
import { Icon, PxIcon, type IconName, type PxIconName } from '../icons';
import { useAskDock } from '../ask';
import { latinDir } from '../data/latinDir';
import { useMedia } from '../media';
import { useInPageBox } from '../pageRegion';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import { InfoTip, plainText, type InfoTipRow } from '../overlays/InfoTip';
import { Tooltip } from '../overlays/Popover';
import { PageArt, artVars, usePageArt } from './PageArt';
import { ActionMenu, type ActionMenuProps, type MenuAction } from '../overlays/Menu';
import { MarkOpens, NamedMenu, NameOpens } from '../overlays/NameMenu';
import { HeadCompact, HeadEntry, type HeadAction } from './headCompact';
import { Row } from './Stack';
import { QuestionsSlot } from './headQuestions';
import { connectHead } from './headSlot';
import { useRootFlag } from '../useRootFlag';
import s from './PageHeader.module.css';

export interface Crumb {
  label: string;
  /** Hash path; the last crumb (current page) has none. */
  href?: string;
  /** The accessible name when the label alone does not say where it goes (a folded "…"). */
  name?: string;
  /** A literal value (an address, a domain, a host name): it keeps its own case, where the row sets words in capitals. */
  literal?: boolean;
}

/** Link to ancestors and keep the nearest parent reachable on narrow screens. */
export function Breadcrumbs({ items }: { items: readonly Crumb[] }) {
  const t = useStrings(kitStrings);
  const parent = [...items.slice(0, -1)].reverse().find((c) => c.href);
  return (
    <>
      <AriaBreadcrumbs className={s.crumbs} aria-label={t('breadcrumbs')}>
        {items.map((c, i) => (
          <Breadcrumb key={`${i}-${c.label}`} className={s.crumb} data-literal={c.literal ? '' : undefined}>
            <AriaLink href={c.href} className={s.crumbLink} aria-label={c.name}>
              {c.label}
            </AriaLink>
            {i < items.length - 1 && !(c.literal && c.label === '/') && (
              <Icon name="chevron-right" size="sm" className={s.crumbSep} />
            )}
          </Breadcrumb>
        ))}
      </AriaBreadcrumbs>
      {parent && (
        <AriaLink href={parent.href} className={s.crumbBack} data-literal={parent.literal ? '' : undefined}>
          <Icon name="chevron-left" size="sm" />
          {parent.label}
        </AriaLink>
      )}
    </>
  );
}

export interface PrimaryAction {
  label: string;
  icon?: IconName;
  /** Override the label's end glyph on the header and the floating action. */
  glyph?: PxIconName;
  /** Decorative marks after the label, in place of the glyph. The terminal keeps only the words. */
  marks?: ReactNode;
  /** Accessible name starting with the visible label, including the meaning of any marks. */
  ariaLabel?: string;
  onPress: () => void;
  isDisabled?: boolean;
  /** Why it is off, while `isDisabled`: the button stays focusable and says so (Button's `disabledReason`). */
  disabledReason?: string;
  busy?: boolean;
}

/** What a name says about its object: a small card with the name as its heading, the object's mark before it and its state
 * after it, and a short list of facts. */
export interface TitleFacts {
  mark?: ReactNode;
  status?: ReactNode;
  rows: readonly InfoTipRow[];
}

export interface PageHeaderProps {
  /** Title shown above the content. */
  title: ReactNode;
  /** A title that is a name says more about its object on hover, keyboard focus and a tap: a short list of facts (kit
   * InfoTip). Only with a title that is plain text; the terminal's header leaves them out. */
  titleFacts?: TitleFacts;
  /** Count beside the title, including zero. */
  count?: ReactNode;
  /** Plain text opens from the info button. Rich content stays visible below the head. */
  subtitle?: ReactNode;
  /** The subtitle has to be read before anything here is used (what it costs, what can't be undone): it stands below the head
   *  everywhere, never behind the info button. */
  must?: boolean;
  /** A quiet, unclamped line for links and other context at the start of the content. */
  context?: ReactNode;
  /** Status pills or chips next to the title. */
  meta?: ReactNode;
  /** Ancestors of the current page in navigation order. */
  breadcrumbs?: readonly Crumb[];
  /** A search control for a page without a main DataTable. */
  search?: ReactNode;
  /** Secondary controls before the menu and the primary action. */
  actions?: ReactNode;
  /** The page's ⋯ control. */
  menu?: ReactNode;
  /** The last control on the title line, including on phones. */
  primary?: PrimaryAction;
  /** Left out, the head shows the page's own drawn object (PageArt, `art` in the page's manifest): a page never brings that
   *  itself. Given only for the one thing the head is about (a Bot's face), the sign of a place inside a page (Loops) or a way
   *  back; app/conformance.headart.test.ts lists each with its reason. The header sets its size and place (one square box for
   *  every page), so a drawing fills its viewBox to the edge and brings no margin of its own. */
  leading?: ReactNode;
  /** 'lg' = the dashboard greeting (28 px); 'sm' = compact 56 px header (ListDetail with a selection). */
  size?: 'lg' | 'md' | 'sm';
  /** A tab strip is drawn directly under this header: the strip's line closes the
   * header, so the header draws no line of its own. DetailPage and ListDetailPage set it for their own `views` and
   * `tabs`; a page that draws a strip itself says so here. */
  tabsFollow?: boolean;
  /** Kept for callers of the floating action API. The page primary stays inline. */
  primaryAsFab?: boolean;
  /** One accent per screen: set by the page (ListDetailPage forwards `header.primaryQuiet`) when the
   * detail's own primary is the accent, so the page's turns secondary: one yellow button per page. */
  primaryQuiet?: boolean;
  /** With size lg, keep the greeting and its sentence together. */
  appearance?: 'display';
  /** Extra class for the component root. */
  className?: string;
}

/** The words of a header's title, with the facts they open when there are some. */
export function TitleText({ title, facts }: { title: ReactNode; facts?: TitleFacts }) {
  if (typeof title !== 'string' || !facts || facts.rows.length === 0) return <>{title}</>;
  return (
    <span className={s.factsName}>
      <InfoTip subject={title} title={title} titleMark={facts.mark} titleStatus={facts.status} text={facts.rows}>{title}</InfoTip>
    </span>
  );
}

function hasSign(icon?: IconName, glyph?: PxIconName) {
  return glyph ? glyph !== 'arrow' : !!icon && icon !== 'arrow-right' && icon !== 'chevron-right';
}

export function useHead(local = false) {
  const [overflow, setOverflow] = useState(false);
  const ref = useCallback((head: HTMLElement | null) => connectHead(head, setOverflow, local), [local]);
  return { ref, overflow };
}

function buttonEntry(child: ReactNode): HeadAction | undefined {
  if (isValidElement<{ children: ReactNode }>(child) && child.type === Tooltip) return buttonEntry(child.props.children);
  if (!isValidElement<ButtonProps | IconButtonProps | LinkButtonProps>(child) ||
      (child.type !== Button && child.type !== IconButton && child.type !== LinkButton)) return;
  const p = child.props;
  if ('href' in p && (p.secret || p.leaveDrawer)) return;
  const label = 'label' in p ? p.label : plainText(p.children) || p['aria-label'];
  if (!label || (!p.onPress && !('href' in p) && !p.isDisabled)) return;
  return {
    label,
    icon: p.icon ?? ('iconEnd' in p ? p.iconEnd : undefined),
    ...('chipIcon' in p && p.chipIcon ? { picture: <PxIcon name={p.chipIcon} /> } : {}),
    ...('href' in p ? { href: p.href, target: p.target, rel: p.rel } : {}),
    shortcut: 'shortcut' in p ? p.shortcut : undefined,
    isDisabled: p.isDisabled || ('busy' in p && p.busy),
    disabledReason: p.disabledReason ?? ('description' in p ? p.description : undefined),
    onPress: p.onPress,
    onAction: () => undefined,
  };
}

function controls(nodes: ReactNode): ReactNode[] {
  // A group's children number their keys from its own start, so they take the group's key along.
  return Children.toArray(nodes).flatMap(child =>
    isValidElement<{ children?: ReactNode }>(child) && (child.type === Fragment || child.type === Row)
      ? controls(child.props.children).map(part => isValidElement(part) ? cloneElement(part, { key: `${child.key}${part.key}` }) : part)
      : [child]);
}

type Entries = Record<number, HeadAction | undefined>;

function HeadControl({ index, movable, update, children }: {
  index: number; movable: boolean; update: Dispatch<SetStateAction<Entries>>; children: ReactNode;
}) {
  const announce = useCallback((entry?: HeadAction) => {
    update(prev => ({ ...prev, [index]: entry }));
  }, [index, update]);
  return (
    <div className={s.actions} data-head-entry={movable ? '' : undefined}>
      <HeadEntry.Provider value={announce}>{children}</HeadEntry.Provider>
    </div>
  );
}

export function HeadControls({ actions, menu, tip: sentence, name, overflow }: Pick<PageHeaderProps, 'actions' | 'menu'> & {
  tip?: string; name: string; overflow: boolean;
}) {
  const id = useId();
  const [custom, update] = useState<Entries>({});
  const [open, setOpen] = useState(false);
  // The questions say the page's sentence themselves (Faq.tsx): one sign of help is enough.
  const [asked, setAsked] = useState(false);
  const tip = asked ? undefined : sentence;
  useEffect(() => { if (!overflow) setOpen(false); }, [overflow]);
  const supplied = isValidElement<ActionMenuProps>(menu) && (menu.type === ActionMenu || menu.type === NamedMenu) ? menu : null;
  const hasMenu = supplied ? !!supplied.props.footer || supplied.props.items.some(item =>
    item !== '-' && (!('items' in item) || item.items.length > 0)) : !!menu;
  const entries: MenuAction[] = [];
  const children = useMemo(() => controls(actions), [actions]);
  const buttons = children.map((child, index) => {
    const entry = buttonEntry(child) ?? custom[index];
    const movable = !!entry && (!menu || !!supplied);
    if (movable) entries.push({ ...entry, id: `${id}-${index}` });
    return <HeadControl key={isValidElement(child) ? child.key : index} index={index} movable={movable} update={update}>{child}</HeadControl>;
  });
  const extra = { overflow: entries, footerNote: tip };
  const more = supplied && overflow ? cloneElement(supplied, extra) : menu;
  const canFold = (hasMenu && !!supplied) || entries.length > 0;
  return (
    <HeadCompact.Provider value>
      {tip && <div className={s.hint} data-head-entry={canFold ? '' : undefined}><InfoTip subject={name} text={tip} /></div>}
      {buttons}
      <QuestionsSlot className={s.questions} about={sentence} onFilled={setAsked} />
      {hasMenu ? <div className={s.menuEnd} data-head-menu="">{more}</div> : entries.length > 0 && (
        <div className={s.menuEnd} data-head-menu="" data-head-extra="">
          <ActionMenu items={entries} footerNote={tip} isOpen={overflow && open} onOpenChange={setOpen} />
        </div>
      )}
    </HeadCompact.Provider>
  );
}

/** Place the page title, navigation and primary action together. */
export function PageHeader({
  title,
  titleFacts,
  count,
  subtitle,
  must = false,
  context,
  meta,
  breadcrumbs,
  search,
  actions,
  menu,
  primary,
  leading,
  size: asked = 'md',
  primaryQuiet = false,
  tabsFollow = false,
  appearance,
  className,
}: PageHeaderProps) {
  // In a tile the tile's own bar names the page: the title is a small one.
  const size = useInPageBox() ? 'sm' : asked;
  const { ref, overflow } = useHead();
  const pageArt = usePageArt();
  const art = leading ? undefined : pageArt;
  const greeting = size === 'lg' && appearance === 'display';
  const name = plainText(title);
  const tip = !greeting && !must && typeof subtitle === 'string' ? subtitle : undefined;
  return (
    <>
      <header data-head-count={count != null ? '' : undefined} ref={ref} className={cx(s.header, s[size], tabsFollow && s.tabsFollow, appearance === 'display' && s.display, className)}>
        <div className={s.row} data-head-row="" style={art && artVars(art)}>
          <span className={s.gap} data-head-gap="" aria-hidden="true"><span className={s.signSize} /><span className={s.searchSize} /></span>
          {breadcrumbs && breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} />}
          {leading && <div className={s.leading}><MarkOpens className={s.mark} data-head-mark="">{leading}</MarkOpens></div>}
          <div className={s.titles}>
            {art && <div className={s.art}><span className={s.artBox}><PageArt art={art} /></span></div>}
            <div className={s.titleLine}>
              <h1 className={s.title} dir={latinDir(title)} tabIndex={-1} data-hub-title="" title={name || undefined}>
                {titleFacts ? <TitleText title={title} facts={titleFacts} /> : <NameOpens>{title}</NameOpens>}
              </h1>
            </div>
            {greeting && subtitle && <div className={s.subtitle}>{subtitle}</div>}
          </div>
          {count != null && <div className={s.count}>{count}</div>}
          {meta && <div className={s.meta}>{meta}</div>}
          <div className={s.tabs} data-head-slot="tabs" />
          <div className={s.tools} data-head-slot="tools" data-head-search={search ? '' : undefined}>{search}</div>
          <HeadControls actions={actions} menu={menu} name={name} tip={tip} overflow={overflow} />
          {primary && <div className={s.primary}><PrimaryButton action={primary} quiet={primaryQuiet} inHead /></div>}
        </div>
        <div data-head-below="" />
      </header>
      {!greeting && subtitle != null && tip === undefined && <div className={s.subtitle}>{subtitle}</div>}
      {context && <div className={s.context}>{context}</div>}
    </>
  );
}

/** A page's primary action as a header button: last in a PageHeader, and last in the DetailHeader of a DetailPage shown
 * in a ListDetail pane (Layouts). `quiet` (the header's `primaryQuiet`) draws it secondary, so the accent is another
 * action's. */
export function PrimaryButton({ action, quiet = false, ref, inHead, size }: { size?: 'sm'; inHead?: boolean; action: PrimaryAction; quiet?: boolean; ref?: Ref<HTMLButtonElement> }) {
  const marked = action.marks != null;
  const foldable = !!inHead && hasSign(action.icon, action.glyph);
  const showSign = !marked || foldable;
  return (
    <Button
      ref={ref}
      size={size}
      variant={quiet ? 'secondary' : 'primary'}
      icon={showSign ? action.icon : undefined}
      className={foldable ? cx(s.foldable, marked && s.withMarks) : undefined}
      nameTooltip={foldable}
      chip={showSign && (!foldable || !action.icon || !!action.glyph || action.icon === 'plus')}
      {...(action.glyph && showSign ? { chipIcon: action.glyph } : {})}
      onPress={action.onPress}
      isDisabled={action.isDisabled}
      disabledReason={action.disabledReason}
      busy={action.busy}
      aria-label={action.ariaLabel ?? action.label}
    >
      {marked ? (
        <span className={s.markedLabel}>
          {action.label}
          <span className={s.marks} aria-hidden="true">{action.marks}</span>
        </span>
      ) : action.label}
    </Button>
  );
}

/** True below 768 px, where the Ask dock opens as a full sheet over the bottom bar. */
const usePhoneSheet = (): boolean => useMedia('(width < 768px)');

/** True when the float's glyph names its action by itself (Button's own rule, chipGlyph: any glyph but the generic
 * arrow), so the float may shrink to it; an arrow alone would be an unlabelled button on touch, where the name's tooltip
 * never opens. */
function glyphNamesAction(action: PrimaryAction): boolean {
  return action.marks == null && chipGlyph(action.glyph, action.icon, undefined) !== 'arrow';
}

/** The floating action button: --fab-h high, at the bottom end above the tab bar; while the content scrolls down it
 * shrinks to its glyph when the glyph names the action (glyphNamesAction), and grows back on scroll up. Hidden while the phone Ask sheet is open (the bottom bar it sits
 * above is hidden then too). */
export function Fab({ action, quiet = false, ref }: { action: PrimaryAction; quiet?: boolean; ref?: Ref<HTMLButtonElement> }) {
  const [small, setSmall] = useState(false);
  const ask = useAskDock();
  const phone = usePhoneSheet();
  const collapsible = glyphNamesAction(action);
  useEffect(() => {
    const main = document.getElementById('hub-main');
    if (!main) return;
    let last = main.scrollTop;
    const onScroll = () => {
      const y = main.scrollTop;
      if (Math.abs(y - last) < 8) return;
      // Shrinking lets the list run on under the button, so its end comes sooner and the browser may move the page back to it:
      // at the very end the button stays as it is.
      if (y < last && y > 48 && y >= main.scrollHeight - main.clientHeight - 1) { last = y; return; }
      setSmall(collapsible && y > last && y > 48);
      last = y;
    };
    main.addEventListener('scroll', onScroll, { passive: true });
    return () => main.removeEventListener('scroll', onScroll);
  }, [collapsible]);
  const visible = !(ask.isOpen && phone);
  useRootFlag('data-shell-fab', visible);
  useRootFlag('data-shell-fab-small', visible && small && collapsible);
  if (!visible) return null;
  // Shrunk only while the glyph names the action: an action that changes to an arrow-only one while shrunk grows back
  // at once, without waiting for the next scroll.
  const shrunk = small && collapsible;
  return createPortal(
    // data-hub-fab: the shell keeps the button's room under the content only while one is drawn; "small" lets the list run
    // on under the shrunk one, with the room after its last row (shell/AppShell.module.css).
    <div className={cx(s.fab, shrunk && s.fabSmall)} data-hub-fab={shrunk ? 'small' : ''}>
      {/* The end glyph is the header button's own (the action's glyph, else the plus for `icon: 'plus'`, else the
          arrow). The label stays mounted (collapsed to 0 by CSS), so the width can animate, focus never moves and the name
          is the same in both states; collapsed, the name also shows as a tooltip. */}
      <Tooltip content={action.label} isDisabled={!shrunk} data-hub-fab-tip="">
        <PrimaryButton ref={ref} action={action} quiet={quiet} />
      </Tooltip>
    </div>,
    document.body,
  );
}

/** A toolbar's control size: 'default' is the toolbar family (40, 44 on a coarse pointer); '32' is the compact rail
 *  (32, 44 on a coarse pointer) of a dense page such as Files. All controls inherit the group size. */
export type ToolbarSize = 'default' | '32';

/** The attribute that carries a toolbar size (kit/tokens.css `[data-tb-size]`). Every size carries it: 'default' is the scope's
 *  inner boundary, so a default toolbar nested in a 32 scope stays default. */
export function toolbarSizeProps(size: ToolbarSize | undefined): { 'data-tb-size': ToolbarSize } {
  return { 'data-tb-size': size === '32' ? '32' : 'default' };
}

/** A toolbar size for a bar a page builds itself (the Files pane head and folder bar): one plain block wrapper that
 *  carries the size; a page that needs it laid out passes its own layout className. Never a page-set attribute. */
export function ToolbarScope({ size, children, className }: { size: ToolbarSize; children: ReactNode; className?: string }) {
  return <div className={className} {...toolbarSizeProps(size)}>{children}</div>;
}

/** A row of controls above content: search, filters, view options on the start side; actions on the end. Use it only
 * for a control row above content; a section's own actions are its ActionBar, and a DataTable brings its own toolbar. A
 * `notice` (a loading or unavailable note, an outcome's sentence) takes its own line under the controls, outside the
 * controls' group, so it never changes how the controls share the row. The root is the same with or without a notice,
 * so a notice coming or going never remounts the controls (a focused control keeps focus). `label` names the group.
 * A group, never role="toolbar": React Aria disables a ToggleButtonGroup's (segmented control's)
 * arrow keys inside any [role="toolbar"], and this row has no arrow keys of its own to give. */
export function Toolbar({ start, end, notice, className, label, size = 'default' }: { start?: ReactNode; end?: ReactNode; notice?: ReactNode; className?: string; label?: string; size?: ToolbarSize }) {
  return (
    <div className={cx(s.toolbarWithNotice, className)} {...toolbarSizeProps(size)}>
      <div className={s.toolbar} role="group" {...(label ? { 'aria-label': label } : {})}>
        <div className={s.toolbarStart}>{start}</div>
        {end && <div className={s.toolbarEnd}>{end}</div>}
      </div>
      {notice && <div className={s.toolbarNotice}>{notice}</div>}
    </div>
  );
}
