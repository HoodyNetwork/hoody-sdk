// The strict page anatomy's descriptors. No
// primitive takes `className` or `style`, and text props are strings: a page describes its sections, the kit draws them.
import type { ReactElement, ReactNode } from 'react';
import type { ComputerReadFailure, ReadWords } from '../../data/computerRead';
import type { Fact, Tone } from '../../data/Display';
import type { IconName, PxIconName } from '../../icons';
import type { MenuList } from '../../overlays/Menu';

export interface ActionSpec {
  /** Stable: focus follows it across the head, the empty state and the ⋯ menu. */
  id: string;
  /** The visible label, 1 to 3 words, never cut. */
  label: string;
  /** The accessible name when it says more than the label ("Upgrade to Pro: sunny-red"); it starts with the label. */
  name?: string;
  icon?: IconName;
  onPress: () => void;
  /** It opens a dialog or a menu (aria-haspopup). */
  opens?: 'dialog' | 'menu';
  busy?: boolean;
  /** Set: the action stays focusable but does nothing; the reason shows on focus, hover and tap (ReasonButton). */
  disabledReason?: string;
  tone?: 'default' | 'danger';
  /** The label is data (a name, an id, a path): shown as written, no theme case. */
  literal?: boolean;
  /** It ends or backs out of the flow (Cancel, Back, Close, Not now): no forward glyph. The glyph is for an action that
   *  goes somewhere or continues. */
  dismiss?: boolean;
  /** Of an ActionBar's secondaries, the one a narrow bar without a primary keeps drawn (else the first): set on the
   *  second where the first may fold into ⋯. */
  leads?: boolean;
  /** The end glyph in place of the forward one: `plus` for an action that adds a thing here (Button's `chipIcon`). */
  chipIcon?: PxIconName;
  /** Drawn in a narrow bar (below 600 px of content) as its `icon` alone, named by its label, so a phone's card head keeps
   *  its title and its actions on one line. Needs `icon`; wide, it is the button with its words (`'always'`: the icon there
   *  too, for a sign everyone knows, Refresh). The terminal draws words. */
  compact?: boolean | 'always';
}

/** A destination: it renders as a real link wherever it is shown, and never folds into a menu. */
export interface LinkSpec {
  id: string;
  label: string;
  name?: string;
  href: string;
  icon?: IconName;
  /** The label is data (a name, an id, a path): shown as written, no theme case. */
  literal?: boolean;
}

export type AnyAction = ActionSpec | LinkSpec;

export const isLinkSpec = (a: AnyAction): a is LinkSpec => 'href' in a;

/** One group of actions (ActionBar, a Section head): at most one primary and two secondaries; the rest go in ⋯. */
export interface SectionActions {
  primary?: AnyAction;
  secondary?: readonly [AnyAction] | readonly [AnyAction, AnyAction];
  menu?: MenuList;
}

export interface EmptySpec {
  title: string;
  body: string;
  /** 'primary' (the default): the section's primary action moves here while the section is empty. */
  action?: AnyAction | 'primary' | 'none';
  learn?: LinkSpec;
  icon?: IconName;
}

declare const wholeBrand: unique symbol;
/** A count of a whole, fresh, unfiltered list. Only core's `wholeCount` makes one; an object literal cannot pose as one. */
export type WholeCount = { readonly total: number; readonly [wholeBrand]: true };

declare const emptyProof: unique symbol;
/** Proof that a list was read whole, fresh and unfiltered, and held nothing. Only core makes one. */
export type EmptyProof = { readonly [emptyProof]: true };

/** What a data section shows. `empty` needs core's proof; the other kinds a page may build. */
export type SectionState =
  | { kind: 'loading'; rows?: number; variant?: 'rows' | 'list' | 'cards' | 'table' }
  | { kind: 'ready' }
  | { kind: 'empty'; proof: EmptyProof }
  | { kind: 'noMatch'; onClear: () => void }
  | { kind: 'partial'; shown: number; onRecheck: () => void; busy?: boolean }
  | { kind: 'stale'; shown: number; error: unknown; onRetry: () => void; busy?: boolean }
  | { kind: 'unknown'; text: string; onRecheck: () => void; busy?: boolean }
  /** `title`: what could not be read, in the page's words ("Couldn't load the offer."); without it the kit's own. `body`: what that
   * means here, in place of the error's own sentence. */
  | { kind: 'failed'; error: unknown; onRetry: () => void; busy?: boolean; title?: string; body?: string }
  /** The whole list could not be read from its computer (or the inventory): the kit's one read-failure notice
   * (ComputerReads) where the body goes, with the page's own words for a reason it can say more precisely. */
  | { kind: 'readFailed'; failures: readonly ComputerReadFailure[]; words?: ReadWords }
  /** The list cannot be read in the scope shown (All realms, no computer): the kit draws the spec's words where the body
   * goes, never a count. Not a proof of empty, so the head's primary stays off. Its action is the spec's own, if any,
   * drawn `quiet` where the page's decisive button stands elsewhere (New note in the header); `second` is the quieter one
   * beside it (Dismiss beside Check again).
   * Also what a drawer or a pane shows in place of its content ("This note is gone"). */
  /** `way`: what ends the state right there when it is more than one button (the realms to pick from, a computer's Start with its
   *  question); it stands in place of `action`. */
  | { kind: 'notHere'; title: string; body?: string; icon?: IconName; action?: AnyAction; quiet?: boolean; second?: AnyAction; learn?: LinkSpec; way?: ReactNode };

export interface SectionProps {
  /** The anchor: deep links and focusSection(id). */
  id: string;
  /** Title shown above the content. */
  title: string;
  /** The same words with the sign before a computer's name in them (`useStringParts` with a ComputerLink). */
  signed?: ReactNode;
  /** Shown beside the title only while the state is ready (or absent) and the total is above zero. */
  count?: WholeCount;
  /** One sentence. */
  description?: string;
  /** Always visible: safety, privacy and money promises only. */
  promise?: string;
  /** Supplemental text behind a quiet "About" control; never the only route to a fact. An element instead: a help button of
   *  its own (the "?" about realms), as on a SettingRow. */
  info?: string | ReactElement;
  /** Controls associated with this content. */
  actions?: SectionActions;
  /** Notice roots only (Band, OutcomeBanner, Outcome). */
  notices?: ReactNode;
  /** Required when the body holds a data leaf. */
  state?: SectionState;
  /** Required when the state can be empty. */
  empty?: EmptySpec;
  /** Additional context for the main content. */
  note?: string;
  /** Semantic treatment of the content. */
  tone?: 'default' | 'danger';
  /** No body padding (a list that runs edge to edge). */
  flush?: boolean;
  /** `feature`: a feature page's section title, a step larger (22 px Oxanium) with a calmer head band, and a long
   *  description a step quieter at reading width. `group` uses the tinted band and smaller title of a table group. */
  headingStyle?: 'feature' | 'group';
  /** The page, tab or table above already names this list, so the section does not say it twice: the title is kept for
   *  assistive technology and deep links (it is the section's name and its heading, drawn visually hidden), and the head
   *  band is left out unless the section also has a count, an About, a description or actions. The section stays the
   *  home of the list's states (loading, empty, failed). Look only: the terminal draws the title. */
  headless?: boolean;
  /** `header`: the note reads in the head band, running on after the description in one paragraph (a feature section whose
   *  long explainer the reference shows up front). The terminal keeps it after the body, where an 80x24 first screen
   *  still reaches the actions. Look only. */
  notePlacement?: 'header';
  /** Content supplied by the caller. */
  children?: ReactNode;
}

export interface SubSectionProps {
  /** Stable identifier for references from other controls. */
  id?: string;
  /** Title shown above the content. */
  title: string;
  /** An explanation after the title: a text behind an "About" control, or a help button of its own (SectionProps `info`). */
  info?: string | ReactElement;
  /** Supporting text for the label. */
  description?: string;
  /** `eyebrow`: the title as quiet mono capitals over a ticket (Referrals' Main code, Your own codes). Look only. */
  headingStyle?: 'eyebrow';
  /** `tag`: the description as a thin outlined tag of mono capitals (a count such as "0 of 3 active"). Look only. */
  descriptionStyle?: 'tag';
  /** Controls associated with this content. */
  actions?: Pick<SectionActions, 'secondary' | 'menu'>;
  /** Current state to render. */
  state?: SectionState;
  /** Content shown when there are no entries. */
  empty?: EmptySpec;
  /** Content supplied by the caller. */
  children?: ReactNode;
}

export interface SectionGroupProps {
  /** The category's title; without it the group only spaces and separates its sections. */
  title?: string;
  /** Required with two or more sections: shown alone while every section is proven empty. */
  firstUse?: EmptySpec;
  /** Content supplied by the caller. */
  children: ReactNode;
}

export interface ItemProps {
  /** Stable identifier for references from other controls. */
  id: string;
  /** Title shown above the content. */
  title: string;
  /** The accessible name when the row says more than its title. */
  name?: string;
  /** The row opens something: click or Enter on the row. With `href` too, the title stays a link (a new tab, copy the
   *  address) and a plain press runs this in place of the link's own navigation (a drawer's opener, useDrawerParam). */
  onOpen?: () => void;
  /** Destination for navigation. */
  href?: string;
  /** Mark before the label. */
  leading?: IconName;
  /** An order mark before the title ("3", "2b"), at most 4 characters; a row takes a mark or a leading icon, not both. */
  mark?: string;
  /** The title is data (a name, an id, a path): shown as written, in the code font. */
  mono?: boolean;
  /** A nested row (a branch's step): one or two levels in, rendered as a list nested under the nearest row above it one
   *  level up. The first row is never indented, and a row is at most one level deeper than the row above it. */
  indent?: 1 | 2;
  /** Secondary information alongside the title. */
  meta?: readonly [string] | readonly [string, string];
  /** `tip` (at most 200 characters) makes the pill's words an InfoTip that explains the status. */
  status?: { tone: Tone; label: string; tip?: string };
  /** What kind of thing the row is ("Agent", "Command"): a plain tag beside the title, never a state's pill. `tip` as `status`. */
  tag?: { label: string; tip?: string };
  /** The status takes its own line under the title in every row, whatever the title's length (a narrow list whose titles
   *  differ in length reads as one column). Default: beside the title while it fits. */
  statusBelow?: boolean;
  /** Structured facts under the row (since, reasons, last failure). */
  details?: readonly Fact[];
  /** Controls associated with this content. */
  actions?: { inline?: readonly [AnyAction] | readonly [AnyAction, AnyAction]; menu?: MenuList };
}

export interface ItemListProps {
  /** The list's accessible name. */
  label: string;
  /** Entries in display order. */
  items: readonly ItemProps[];
}
