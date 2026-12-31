// ConnectWindow: connecting a provider always happens in this one window, never in the middle of a page or a chat. Where a model needs
// it, the page has one line and one button; the press opens the window and starts there.
//   - PlanWindow: a person's own plan (PlanSignIn, the same props). RowWindow: ChatGPT's sign-in or a key (RowSetup, the same props).
//   - Connected, the window closes by itself and the person is where they were. What still goes on then (the plan's models being read)
//     is said in the page, by PlanSignIn's own line.
//   - `isOpen` with `onOpenChange`: the page opens it by a press of its own (a model in its list, Create). Left out, the button does.
//   - A job that runs for another place never opens it. Closed while a sign-in runs, the same button leads back to it.
//   - The terminal Hub has no page around a step: there it stands where it stood.
import { hostEnv, plan } from '@core';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '../controls/Button';
import { RowNote } from '../data/Display';
import { Row } from '../layouts/Stack';
import { Drawer } from '../overlays/Drawer';
import { Beside } from '../overlays/Drawer.shared';
import { useStrings } from '../strings';
import { PlanSignIn, startPlan, usePlanJob, usePlanView, type PlanSignInProps } from './PlanSignIn';
import { providerFigure, providerTitleMark } from './providerFigure';
import { ProviderHelp, useProviderHead } from './ProviderHead';
import { RowSetup, type RowSetupProps } from './RowSetup';
import strings from './PlanSignIn.strings.en.json';

export interface ConnectWindowControl {
  isOpen?: boolean;
  /** `connected`: it closes because the provider is connected, not because the person closed it. */
  onOpenChange?: (open: boolean, connected: boolean) => void;
}

function useOpen({ isOpen, onOpenChange }: ConnectWindowControl): [boolean, (open: boolean, connected?: boolean) => void] {
  const [own, setOwn] = useState(false);
  return [isOpen ?? own, (open, connected = false) => { setOwn(open); onOpenChange?.(open, connected); }];
}

/** Connected, the button that opened the window is gone, and the keyboard would land on the page's title. It goes to what stands
 *  nearest to where that button was: the text box there, else the last control. */
function useNearby(isOpen: boolean): () => HTMLElement | null {
  const around = useRef<HTMLElement[]>([]);
  const was = useRef(false);
  if (isOpen && !was.current) {
    around.current = [];
    for (let el = document.activeElement?.parentElement; el && el !== document.body; el = el.parentElement) around.current.push(el);
  }
  const closedAt = useRef(0);
  if (was.current && !isOpen) closedAt.current = Date.now();
  was.current = isOpen;
  // A chat takes the whole card away once it is connected, and the drawer's own return goes with it: then it is done from here.
  useEffect(() => () => {
    if (hostEnv().browserPage !== true || Date.now() - closedAt.current > GONE_MS) return;
    const page = document;
    for (const ms of [0, GONE_MS / 2]) setTimeout(() => {
      if (page.activeElement === null || page.activeElement === page.body) nearest(around.current)?.focus();
    }, ms);
  }, []);
  return () => nearest(around.current);
}

/** A card that goes this soon after its window closed went because of it. */
const GONE_MS = 1000;

function nearest(around: readonly HTMLElement[]): HTMLElement | null {
  const there = around.filter((el) => el.isConnected);
  const open = (el: HTMLElement, what: string) => [...el.querySelectorAll<HTMLElement>(what)].filter((x) => !x.matches(':disabled') && x.closest('[inert], [aria-hidden="true"], [hidden]') === null);
  // In a chat one goes on writing: its message box, also where another message's buttons stand nearer.
  for (const el of there) {
    const box = open(el, '[data-message-box] :is(textarea, [role="textbox"])')[0];
    if (box) return box;
  }
  for (const el of there) {
    const all = open(el, 'textarea, [role="textbox"], input, button, a[href]');
    const to = all.find((x) => x.matches('textarea, [role="textbox"]')) ?? all.at(-1);
    if (to) return to;
  }
  return null;
}

function Window({ id, label, computer, help = false, isOpen, onClose, children }: { id: string; label: string; computer: string; help?: boolean; isOpen: boolean; onClose: () => void; children: ReactNode }) {
  const head = useProviderHead(id, label);
  const nearby = useNearby(isOpen);
  return (
    // It may stand over a form's own drawer: Back then closes this one first.
    <Beside>
      <Drawer sign="ai" noSign size="md" height="fit" overlayId="connect-provider" resizeKey="connect-provider" isOpen={isOpen} onOpenChange={(open) => { if (!open) onClose(); }} returnFocus={nearby}
        title={head.title} titleMark={providerTitleMark(id, head.name)} why={head.why} figure={providerFigure(id, head.name)} actions={help ? <ProviderHelp id={id} computer={computer} /> : undefined}>
        {isOpen ? children : null}
      </Drawer>
    </Beside>
  );
}

export function PlanWindow({ isOpen, onOpenChange, ...p }: PlanSignInProps & ConnectWindowControl) {
  const t = useStrings(strings);
  const { member, target, realm, computer, signedIn, use = 'chat', onReady, step = null, tooOld = false } = p;
  const job = usePlanJob(member, target, realm);
  const v = usePlanView(job);
  const [open, setOpen] = useOpen({ ...(isOpen !== undefined ? { isOpen } : {}), ...(onOpenChange ? { onOpenChange } : {}) });
  const web = hostEnv().browserPage === true;
  // Only the drawn PlanSignIn watches the job: closed before anything was typed, the job must notice that nobody looks, and pause.
  // Told once per finished job, also when another one was done in between; the two places PlanSignIn is drawn in tell nobody.
  const doneAt = v?.at === 'done' ? v.doneAt : null;
  const told = useRef(new Map<plan.PlanJob, number>());
  const now = useRef({ onReady, step, setOpen });
  now.current = { onReady, step, setOpen };
  useEffect(() => {
    // Too old, the line in the page tells it itself: once its restart is through.
    if (!web || tooOld || job === null || doneAt === null || told.current.get(job) === doneAt) return;
    told.current.set(job, doneAt);
    // A waiting step owns the refresh (PlanSignIn).
    if (!now.current.step) now.current.onReady?.();
  }, [web, tooOld, job, doneAt]);
  // Connected, or nothing to sign in to: it closes, also where the press came when that was so already. Else it would open by itself later.
  const over = web && (tooOld || doneAt !== null);
  useEffect(() => { if (over && open) now.current.setOpen(false, true); }, [over, open]);
  if (!web) return <PlanSignIn {...p} />;
  // An agent too old for the plan is no sign-in: its restart is one line in the page, and so is what goes on once it is done.
  // Signed in there already: an update, or switching it on, asks the person for nothing. That is no connecting and stays one line in the
  // page, unless it turns out that a sign-in is needed after all.
  const isIn = signedIn === 'old' || signedIn === 'off';
  const here = !open && (isIn ? v?.at !== 'link' : v?.at === 'working' && v.doing === 'finish');
  const press = () => {
    setOpen(true);
    if (v === null || v.at === 'idle') startPlan(job, signedIn === 'ended', undefined, use);
  };
  const quiet = () => undefined;
  return (
    <>
      {over || here ? <PlanSignIn {...p} {...(tooOld ? {} : { onReady: quiet })} {...(here && v?.at === 'working' ? { titled: false } : {})} /> : (
        <Row gap={2} align="center" wrap>
          {/* Open, the window says how it stands. */}
          {!open && (p.titled || isIn || v?.why === 'unsure') && <RowNote>{v?.why === 'unsure' ? t('why.unsureHere') : t(`needs.${member}`)}</RowNote>}
          <Button variant="primary" size="sm" isDisabled={!job} onPress={press}>{t(`sign.${member}`)}</Button>
        </Row>
      )}
      <Window id={member === plan.AGY ? 'google' : 'anthropic'} label={t(`name.${member}`)} computer={computer} help isOpen={open && !over} onClose={() => setOpen(false)}>
        <PlanSignIn {...p} titled={false} onReady={quiet} />
      </Window>
    </>
  );
}

export function RowWindow({ isOpen, onOpenChange, label, onReady, ...p }: Omit<RowSetupProps, 'started'> & ConnectWindowControl & { /** The provider, by its name. */ label: string }) {
  const [open, setOpen] = useOpen({ ...(isOpen !== undefined ? { isOpen } : {}), ...(onOpenChange ? { onOpenChange } : {}) });
  const id = p.connect.provider;
  const head = useProviderHead(id, label);
  // The window stays until the computer has named the models: then the one to use is handed back.
  const setup = <RowSetup {...p} started={open} onReady={(spec) => { setOpen(false, true); onReady(spec); }} />;
  if (hostEnv().browserPage !== true) return setup;
  return (
    <>
      <Row>
        <Button literal variant="primary" size="sm" isDisabled={p.isDisabled} onPress={() => setOpen(true)}>{head.title}</Button>
      </Row>
      <Window id={id} label={label} computer={p.computer} isOpen={open} onClose={() => setOpen(false)}>{setup}</Window>
    </>
  );
}
