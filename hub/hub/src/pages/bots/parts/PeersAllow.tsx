// "Allow a Bot to ask this Bot" / "Allow this Bot to ask a Bot": pick one of the owner's Bots on another computer, see both
// fingerprints and what the permission means, then run the SDK helper's pairing with each step shown as it goes. The two
// Bots are pinned as shown (uid and full fingerprint): the helper checks them before its first write and stops, nothing
// written, when either changed. It ends done, waiting for Hoody's servers, half-finished (Finish setup and Remove are in the
// list), stopped, or unknown (Check again reads it). The drawer never sees a key secret.
import { Band, Button, Drawer, Facts, OutcomeBanner, RuleChecklist, Select, Stack, useStrings, type Option } from '@kit';
import { useEffect, useRef, useState } from 'react';
import type { Computer } from '../data';
import { botRefOf, checkPeerAttempt, readOtherMessaging, startPeerAttempt, usePeerAttempt, type PeerAttempt } from '../peers.data';
import { ALLOW_STEPS, unavailableReason, type PeerChoice, type PeerDirection, type PeerFailure, type PeerSide } from '../peers.logic';
import { formatBotFingerprint, type BotMessagingState } from '../peers.sdk';
import { CleanOldCopy, linkOffWords, nextWords, pairedWords, peerError, peerErrorKey, shownName } from './Peers';
import strings from './Peers.strings.en.json';

type T = ReturnType<typeof useStrings<typeof strings>>;

interface Props {
  open: boolean;
  direction: PeerDirection;
  onClose: () => void;
  /** The Bot whose page opened the drawer. `fingerprint`: its display form, '' while messaging is off; `fullFingerprint`:
   *  the `sha256:` form the helper checks. */
  self: { key: string; name: string; computerId: string; realm: string; botId: string; uid: string; fingerprint: string; fullFingerprint: string };
  choices: readonly PeerChoice[];
  computers: readonly Computer[];
}

type OtherRead = { key: string; state: BotMessagingState | null; error: PeerFailure | null } | null;

export function PeerAllowDrawer({ open, direction, onClose, self, choices, computers }: Props) {
  const t = useStrings(strings);
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const [other, setOther] = useState<OtherRead>(null);
  // The attempt this opening started (its id, known at the press): the drawer shows only that one's steps and end.
  const [sent, setSent] = useState<number | null>(null);
  const mine = usePeerAttempt(sent);
  const pressed = useRef(false);

  // A fresh opening starts empty: no Bot picked, nothing read, no steps.
  useEffect(() => {
    if (!open) return;
    setPicked(undefined);
    setOther(null);
    setSent(null);
    pressed.current = false;
  }, [open, direction]);

  // The other Bot's messaging (its uid and fingerprint), read once per pick; a late answer for an earlier pick is dropped.
  useEffect(() => {
    if (!picked) return;
    let live = true;
    setOther(null);
    void readOtherMessaging(picked).then((r) => {
      if (live) setOther({ key: picked, ...r });
    });
    return () => {
      live = false;
    };
  }, [picked]);

  const choice = choices.find((c) => c.key === picked);
  const computerName = (id: string): string => shownName(computers.find((c) => c.id === id)?.name ?? '') || id.slice(0, 4);
  const options: Option[] = choices.map((c) => ({
    value: c.key,
    label: t('peers.pick.option', { name: shownName(c.name), computer: computerName(c.computerId) }),
    ...(c.why ? { isDisabled: true, description: t(`peers.pick.why.${c.why}`) } : {}),
  }));
  const pickable = choices.some((c) => c.why === null);
  const otherName = choice ? shownName(choice.name) : '';
  const names = direction === 'in' ? { asker: otherName, answerer: self.name } : { asker: self.name, answerer: otherName };
  const otherRead = other && other.key === picked ? other : null;
  const otherState = otherRead?.state ?? null;
  const otherFp = otherState?.keys ? formatBotFingerprint(otherState.keys.fingerprint) : '';
  const otherOff = otherState !== null && !otherState.enabled;
  // The picked Bot cannot use messaging at all (its kind, its computer or its build): said before anything else about it.
  const why = otherState?.unavailable ? unavailableReason(otherState.unavailable) : null;
  // The keys are spelled out (the same table as Peers.tsx uses) so the page's text checks can read each sentence.
  // Two groups of three keep each choice a short chain the checks follow.
  const otherUnavailable = why === null ? null : t(
    why === 'fusion' || why === 'noComputer' || why === 'ownerUnknown'
      ? (why === 'fusion' ? 'peers.err.unavailableFusion' : why === 'noComputer' ? 'peers.err.unavailableNoComputer' : 'peers.err.unavailableOwnerUnknown')
      : (why === 'unsupportedBuild' ? 'peers.err.unavailableUnsupportedBuild' : why === 'computerMismatch' ? 'peers.err.unavailableComputerMismatch' : 'peers.err.unavailable'),
  );
  const thisOff = self.fingerprint === '';

  const running = mine?.running === true;
  const ended = mine !== null && !mine.running;
  // The picked Bot must still be the one this read named (its uid), with keys to show, before Allow is offered.
  const sameOther = !!choice && !!otherState && (choice.uid === '' || otherState.botUid === choice.uid);
  const ready = !!choice && choice.why === null && otherState?.enabled === true && !otherState.unavailable && !!otherState.keys && sameOther && !thisOff && !running && !ended;

  const go = () => {
    if (pressed.current || !ready || !choice || !otherState) return;
    const me: PeerSide = { key: self.key, computerId: self.computerId, realm: self.realm, botId: self.botId, uid: self.uid, fingerprint: self.fullFingerprint };
    const ref = botRefOf(choice.key);
    if (!ref) return;
    // Exactly the Bot and fingerprint the drawer shows.
    const them: PeerSide = { key: choice.key, computerId: ref.computerId, realm: ref.realm ?? 'global', botId: ref.botId, uid: otherState.botUid, fingerprint: otherState.keys?.fingerprint ?? '' };
    const pair = direction === 'in' ? { asker: them, answerer: me } : { asker: me, answerer: them };
    const started = startPeerAttempt({ kind: 'allow', origin: self.key, ...pair, askerName: names.asker, answererName: names.answerer });
    // Another change of these two Bots is under way: nothing new was recorded, and the drawer takes nothing.
    if (!started) return;
    pressed.current = true;
    setSent(started.id);
  };

  const stepRules = (mine ? ALLOW_STEPS : []).map((s) => ({ id: s, label: mine?.current === s ? t('peers.working', { step: t(`peers.step.${s}`) }) : t(`peers.step.${s}`), met: mine?.done.includes(s) === true }));

  return (
    <Drawer
      overlayId="bots-peers-allow-drawer"
      resizeKey="bots-peers-allow"
      isOpen={open}
      onOpenChange={(o) => !o && onClose()}
      size="sm"
      title={direction === 'in' ? t('peers.drawer.inTitle', { name: self.name }) : t('peers.drawer.outTitle', { name: self.name })}
      busy={running}
      cancel={ended ? false : t('peers.cancel')}
      topNote={mine && !mine.running ? (mine.end ?? null) : null}
      primary={
        <Button variant="primary" busy={running} isDisabled={!ended && !ready} onPress={ended ? onClose : go}>
          {ended ? t('peers.close') : t('peers.allowGo')}
        </Button>
      }
    >
      <Stack gap={3}>
        {/* How the allow ended, at the body's top (topNote brings it into view): the banners carry Check again and details. */}
        {mine && !mine.running && <AllowEnd t={t} a={mine} names={names} />}
        <Select
          label={t('peers.pick.label')}
          placeholder={t('peers.pick.placeholder')}
          description={
            thisOff
              ? t('peers.thisOff')
              : choices.length === 0
                ? t('peers.pick.none')
                : !pickable
                  ? t('peers.pick.noneUsable')
                  : otherUnavailable !== null
                    ? otherUnavailable
                    : otherOff
                      ? t('peers.otherOff', { name: otherName })
                      : t('peers.drawer.sub')
          }
          options={options}
          value={picked}
          onChange={(v) => setPicked(v)}
          isDisabled={running || ended}
        />
        {choice && (
          <>
            <Facts
              label={t('peers.fp.label')}
              columns={1}
              layout="spec"
              items={[
                { label: t('peers.fp.of', { name: self.name }), value: self.fingerprint || t('peers.fp.none'), mono: self.fingerprint !== '' },
                { label: t('peers.fp.of', { name: otherName }), value: otherFp || (otherRead ? t('peers.fp.none') : t('peers.fp.reading')), mono: otherFp !== '' },
              ]}
            />
            {otherRead?.error && <OutcomeBanner kind="failed" body={t(peerErrorKey(otherRead.error))} error={peerError(otherRead.error)} />}
            {otherRead && !otherRead.error && !sameOther && <OutcomeBanner kind="failed" /* noDetails: the Bot read is not the one listed; said in words */ body={t('peers.err.botChanged')} />}
            <Band size="table" /* noDetails: what the permission means, before the press */>{t('peers.meaning', names)}</Band>
          </>
        )}
        {mine && <RuleChecklist label={t('peers.progress')} rules={stepRules} />}
      </Stack>
    </Drawer>
  );
}

function AllowEnd({ t, a, names }: { t: T; a: PeerAttempt; names: { asker: string; answerer: string } }) {
  const step = a.step ? t(`peers.step.${a.step}`) : '';
  if (a.end === 'done') {
    const notes = [a.answererPrivate ? t('peers.end.answererPrivate', { answerer: names.answerer }) : '', a.answererLinkOff ? linkOffWords(t, a, names) : ''].filter((w) => w !== '');
    return <OutcomeBanner kind="done" /* noDetails: a success */ title={pairedWords(t, a, names)} body={notes.length > 0 ? notes.join(' ') : undefined} />;
  }
  if (a.end === 'waiting') {
    const words = [t('peers.end.waitHosts'), t('peers.end.next.wait')].join(' ');
    return (
      <Band size="table" /* noDetails: switched on, Hoody's servers still taking it */ tone="neutral">
        {words}
      </Band>
    );
  }
  if (a.end === 'half') {
    // The permission exists; the list offers Finish setup and Remove. The words say where it stopped and why.
    const body = [t('peers.end.half', { step: step || t('peers.step.activate_pair') }), a.failure ? t(peerErrorKey(a.failure, a)) : '', a.oldCopyGone ? t('peers.end.oldCopyGone') : '', nextWords(t, a)].filter((w) => w !== '').join(' ');
    return (
      <>
        <OutcomeBanner
          kind="failed"
          body={body}
          error={a.failure ? peerError(a.failure) : undefined}
          /* noDetails: a read found it half set up; no refusal came with it */
        />
        {a.oldCopy ? <CleanOldCopy t={t} a={a} /> : null}
      </>
    );
  }
  if (a.end === 'unknown') {
    return (
      <OutcomeBanner
        kind="pending"
        known={step ? t('peers.maybe.knownAt', { step }) : t('peers.maybe.known')}
        checkLine={t('peers.maybe.check')}
        attempt={a}
        error={a.failure ? peerError(a.failure, 'pending') : { outcome: 'pending' }}
        checking={a.checking}
        onCheck={() => void checkPeerAttempt(a.id)}
      />
    );
  }
  if (a.end === 'stopped' || a.end === 'failed') {
    const body = a.failure ? [t(peerErrorKey(a.failure, a)), step ? t('peers.end.at', { step }) : ''].filter((w) => w !== '').join(' ') : null;
    return <OutcomeBanner kind="failed" title={t('peers.end.stopped')} body={body} error={a.failure ? peerError(a.failure) : undefined} /* noDetails: a fresh read showed nothing was set up */ />;
  }
  return null;
}
