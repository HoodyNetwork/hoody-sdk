// The boxes a custom theme never restyles (fixed regions), chosen by what they say, not by tone: approvals, identity,
// recovery, warnings and outcomes, and payment. Each is a box the Hub already renders; it is marked on that root, never
// wrapped (an added element breaks sibling selectors, `:empty` rules, inline notices and placed bands). This list says
// where each root is; the test (app/conformance.protectedroots.test.ts) holds every anchor to exactly one place in its
// file, so a moved or renamed root is noticed before the marking relies on it.
//
// The raw page alerts and outcomes (`role` that can be "alert", `data-outcome=`) are counted per file in
// RAW_ALERT_SITES: the rendered sweep proves each one sits in a fixed region, and a new site is caught here first.
// Test-only: the readers parse the source with TypeScript, so quotes, conditions and JSX before the attribute count.
import ts from 'typescript';

export type RootGroup = 'approvals' | 'identity' | 'recovery' | 'warnings' | 'payment';

export interface ProtectedRoot {
  /** A short name for the region. */
  id: string;
  group: RootGroup;
  /** hub/src-relative file that renders the root. */
  file: string;
  /** Source text that names the root, exactly once in the file. */
  root: string;
  /** Source text that must render inside the root: within the JSX element `root` opens (rootElement). */
  holds?: readonly string[];
  /** What the region keeps readable. */
  why: string;
}

export const PROTECTED_ROOTS: readonly ProtectedRoot[] = [
  // Approvals.
  { id: 'gate-card', group: 'approvals', file: 'kit/agent/GateCard.tsx', root: 'export function GateCard(', why: 'an agent action waiting for a yes or no' },
  { id: 'approval-section', group: 'approvals', file: 'kit/agent/ApprovalSection.tsx', root: 'export function ApprovalSection(', why: 'the approvals list' },
  { id: 'approval-mode', group: 'approvals', file: 'kit/agent/ApprovalMode.tsx', root: 'export function ApprovalMode(', why: 'how a computer approves actions' },
  { id: 'bots-gate-card', group: 'approvals', file: 'pages/bots/parts/GateCard.tsx', root: 'export const GateCard = forwardRef<', why: 'a Bot action waiting for a yes or no' },
  {
    id: 'bots-auto-approve',
    group: 'approvals',
    file: 'pages/bots/parts/AutoApprove.tsx',
    root: '<StatusToggle tone={tone} icon="sliders"',
    holds: ['{label}'],
    why: 'the button that says whether a Bot\'s tasks act without asking, and its mixed or unknown state (the kit StatusToggle takes the marker on its own button)',
  },
  { id: 'bots-auto-approve-mount', group: 'approvals', file: 'pages/bots/parts/BotPane.tsx', root: '<AutoApprove bot={bot} save={autoSave}', why: 'where the Bot pane places the Allow everything button' },
  { id: 'board-waiting', group: 'approvals', file: 'pages/board/parts/BoardWaiting.tsx', root: 'export function BoardWaiting(', why: 'Bot approvals waiting in Board tiles out of sight, and the Show that reaches them' },
  // Identity.
  { id: 'topbar-context', group: 'identity', file: 'shell/TopBar.tsx', root: '<div className={s.context}>', why: 'which realm and computer the page acts on (the phone context chip below 768 px)' },
  { id: 'sidebar-computer-switch', group: 'identity', file: 'shell/Sidebar.tsx', root: '<AriaButton className={s.groupSwitch} onPress={openSwitcher}>', why: 'the computer the sidebar group belongs to' },
  { id: 'sidebar-computer-static', group: 'identity', file: 'shell/Sidebar.tsx', root: '<div className={s.groupSwitch}>{machine}</div>', why: 'the computer name when there is nothing to switch to' },
  { id: 'realm-switch-line', group: 'identity', file: 'shell/regions.tsx', root: 'data-hub-switch-line=""', why: 'the line that says a realm switch is happening' },
  { id: 'account-avatar', group: 'identity', file: 'shell/Switchers.tsx', root: '<AriaButton ref={anchor} className={cx(s.avatarBtn', why: 'whose account is signed in' },
  { id: 'ask-header', group: 'identity', file: 'shell/AskDock.tsx', root: '<header className={s.head}>', why: 'where the Ask dock acts' },
  { id: 'realm-band', group: 'identity', file: 'kit/agent/RealmBand.tsx', root: 'export function RealmBand(', why: 'the realm and computer an agent works in, whatever its tone' },
  // Recovery.
  { id: 'lock-screen', group: 'recovery', file: 'shell/LockScreen.tsx', root: 'data-hub-lock-screen=""', holds: ['id="hub-lock-title"'], why: 'the passcode lock screen in #hub-lock-host' },
  { id: 'first-run', group: 'recovery', file: 'standalone/FirstRun.tsx', root: 'export function FirstRun(', why: 'the one-file Hub sign-in' },
  { id: 'token-sign-in', group: 'recovery', file: 'standalone/TokenSignIn.tsx', root: 'export function TokenSignIn(', why: 'sign-in with a token' },
  { id: 'password-sign-in', group: 'recovery', file: 'standalone/PasswordSignIn.tsx', root: 'export function usePasswordSignIn(', why: 'sign-in with a password and its second step' },
  { id: 'notice-screen', group: 'recovery', file: 'shell/notices.tsx', root: 'function NoticeScreen(', why: 'a whole-page notice (maintenance, signed out)' },
  // Warnings and outcomes.
  { id: 'band', group: 'warnings', file: 'kit/states/Band.tsx', root: 'export function Band(', why: 'a warn or danger band, a held band, a pending band (with `attach`, the band box only)' },
  { id: 'held-band', group: 'warnings', file: 'kit/states/HeldBand.tsx', root: 'export function HeldBand(', why: 'a change whose result is not known yet' },
  { id: 'notice-warn', group: 'warnings', file: 'kit/states/Band.tsx', root: 'export function Notice(', why: 'a warning notice' },
  { id: 'outcome-banner', group: 'warnings', file: 'kit/states/States.tsx', root: 'export function OutcomeBanner(', why: 'what happened to an action, every kind' },
  { id: 'outcome', group: 'warnings', file: 'kit/forms/Outcome.tsx', root: 'export function Outcome(', why: 'what happened to an action, inline' },
  { id: 'notice-row', group: 'warnings', file: 'shell/notices.tsx', root: 'export function NoticeRow(', why: 'the shell notice row and announcement bars' },
  { id: 'vault-held-row', group: 'warnings', file: 'pages/vault/parts/Holds.tsx', root: '<div role="alert" /* role: compact inline held-delete status row under entry header */ data-outcome="pending">', why: 'a delete whose result is not known yet' },
  // Payment.
  { id: 'header-readout', group: 'payment', file: 'kit/layouts/HeaderReadout.tsx', root: 'export function HeaderReadout(', why: 'the balance in warn, pending and error' },
  { id: 'ledger-strip', group: 'payment', file: 'kit/data/Ledger.tsx', root: 'data-ledger-strip=""', why: 'a shortfall under a money list' },
  { id: 'billing-band', group: 'payment', file: 'pages/billing/parts/Bits.tsx', root: '<div data-band={dataAttr} data-outcome={outcome} className={needs ? s.waits : undefined}>', why: 'every billing page band, whatever its tone: the held top-up, payment returns, a suspended account' },
];

/** Today's raw page alerts and outcomes per hub/src file under pages/ (a JSX element carrying `role="alert"` or
 *  `data-outcome=`). A file may not gain one unlisted; a cleaned file lowers its row (conformance/ratchet.ts). */
export const RAW_ALERT_SITES: Readonly<Record<string, number>> = {
  'pages/ai/agents/Source.tsx': 2,
  'pages/ai/auto/workflows/Source.tsx': 2,
  'pages/ai/menu.tsx': 1, // the chats could not be read, in place of the list; the kit's ErrorState is an alert too
  'pages/billing/order/Order.tsx': 1, // a mark on the finished order, no alert: the text inside is a status
  'pages/billing/parts/Bits.tsx': 1,
  'pages/billing/parts/CheckoutDrawer.tsx': 2,
  'pages/board/options/Rows.tsx': 1, // why a chooser's value can't stand, as the kit's field errors
  'pages/board/parts/TileCard.tsx': 1,
  'pages/bots/parts/ActivityTab.tsx': 1, // the person's own message was not sent, with Try again and Edit
  'pages/computers/parts/Held.tsx': 1, // a hidden mark for the shell, nothing is announced
  'pages/computers/parts/ProjectPeople.tsx': 1,
  'pages/files/places/ChangeKey.tsx': 1, // a mark for the shell around a kit Band
  'pages/keys/parts/KeyFields.tsx': 1, // a field error under the list, as the kit's field errors
  'pages/keys/parts/RightsPicker.tsx': 1,
  'pages/schedules/parts/OpNote.tsx': 3,
  'pages/scripts/new/StepWhat.tsx': 1, // a field error under the message box, which has none of its own; as the kit's field errors
  'pages/scripts/parts/AiDrawer.tsx': 1,
  'pages/support/parts/Attempt.tsx': 1,
  'pages/vault/parts/Holds.tsx': 1,
};

const parse = (text: string) => ts.createSourceFile('x.tsx', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
type Opening = ts.JsxOpeningElement | ts.JsxSelfClosingElement;
/** Every JSX opening tag in a parsed file, in source order. */
function openings(sf: ts.SourceFile): Opening[] {
  const out: Opening[] = [];
  const walk = (n: ts.Node) => {
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) out.push(n);
    ts.forEachChild(n, walk);
  };
  walk(sf);
  return out;
}
/** Whether an expression can produce the string "alert" (a literal, or a branch of a condition or a logical). */
function canBeAlert(e: ts.Node | undefined): boolean {
  if (!e) return false;
  if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) return e.text === 'alert';
  let found = false;
  ts.forEachChild(e, (c) => {
    if (!found && !ts.isJsxElement(c) && !ts.isJsxSelfClosingElement(c) && canBeAlert(c)) found = true;
  });
  return found;
}

/** The JSX elements in one source text that carry a `role` that can be "alert" (quoted either way, or chosen by a
 *  condition) or any `data-outcome`. A comment or a selector string is no element. */
export function rawAlertSites(text: string): number {
  return openings(parse(text)).filter((o) =>
    o.attributes.properties.some((a) => {
      if (!ts.isJsxAttribute(a)) return false;
      const name = a.name.getText();
      if (name === 'data-outcome') return true;
      return name === 'role' && canBeAlert(a.initializer && ts.isJsxExpression(a.initializer) ? a.initializer.expression : a.initializer);
    }),
  ).length;
}

/** The source span [start, end) of the JSX element whose opening tag holds `anchor` (the innermost one), or null when
 *  the anchor is in no opening tag (a function declaration: the root is what the function returns). */
export function rootElement(text: string, anchor: string): [number, number] | null {
  const at = text.indexOf(anchor);
  if (at < 0) return null;
  const hits = openings(parse(text)).filter((o) => o.getStart() <= at && at < o.end);
  const o = hits.pop();
  if (!o) return null;
  const el = ts.isJsxOpeningElement(o) ? o.parent : o;
  return [el.getStart(), el.end];
}

/** Whether `hold` is written inside the element `anchor` opens. */
export function holdsInside(text: string, anchor: string, hold: string): boolean {
  const span = rootElement(text, anchor);
  if (!span) return false;
  const at = text.indexOf(hold, span[0]);
  return at >= 0 && at + hold.length <= span[1];
}

/**
 * The phone bottom bar's count cases the rendered count check runs (one fixture each; shell/BottomNav.fixtures.test.tsx
 * renders BottomNav itself with each and checks it draws what the case is there to judge). The AI tab draws its running
 * count OR its waiting dot, never both: a running count hides the dot. So the dot has its own fixture with nothing
 * running, or the check would never see it.
 */
export interface BarFixture {
  id: string;
  /** The current tab ('more' when More is). */
  current: 'home' | 'ai' | 'computers' | 'bots' | 'more';
  botsWaiting: number;
  aiRunning: number;
  askWaiting: boolean;
  /** Unread items on pages behind More (Mail, Support). */
  moreUnread: number;
  /** What the case must draw and judge. */
  expects: 'bots-count' | 'ai-count' | 'ai-dot' | 'more-dot';
}

export const BAR_FIXTURES: readonly BarFixture[] = [
  { id: 'bots-current-needs-you', current: 'bots', botsWaiting: 3, aiRunning: 0, askWaiting: false, moreUnread: 0, expects: 'bots-count' },
  { id: 'ai-current-running', current: 'ai', botsWaiting: 0, aiRunning: 2, askWaiting: false, moreUnread: 0, expects: 'ai-count' },
  { id: 'ai-current-waiting', current: 'ai', botsWaiting: 0, aiRunning: 0, askWaiting: true, moreUnread: 0, expects: 'ai-dot' },
  { id: 'ai-rest-waiting', current: 'home', botsWaiting: 0, aiRunning: 0, askWaiting: true, moreUnread: 0, expects: 'ai-dot' },
  { id: 'more-current-unread', current: 'more', botsWaiting: 0, aiRunning: 0, askWaiting: false, moreUnread: 4, expects: 'more-dot' },
  { id: 'more-rest-unread', current: 'home', botsWaiting: 0, aiRunning: 0, askWaiting: false, moreUnread: 4, expects: 'more-dot' },
];
