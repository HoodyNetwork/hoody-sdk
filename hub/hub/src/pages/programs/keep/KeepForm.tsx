// The form of "Keep a program running": what runs, where, and when it starts are open; what happens when it stops, its port and
// the rest are one line each with the present answer, and open in place. Every field of the window before it has a place here.
import type { Target } from '@core';
import { ActionMenu, Button, FormSection, InfoTip, RowNote, NumberTextField, SegmentedControl, Stack, TextField, Why, lazyPanel, listedChoice, useShellData, useStrings, type FaqItem } from '@kit';
import { LabelAction } from '@kit/forms/LabelAction';
import { useMemo, useRef } from 'react';
import { ComputerPick, FolderPick, PickField } from '../../../kit/pick';
import { CommandLine, StartCards, StartField, StartFold, StartFolds, StartForm, StartLabel, StartTwo } from '../../../kit/start';
import { loadLauncher } from '../../apps/links';
import { chooserAbs, chooserDir, useFileChooserHost } from '../../files/links';
import { ENTER_SENDS } from '../parts/listPlan';
import { EnvFields, HeldAdd, LimitFields, LogFields, PortFields } from '../sandbox/AddFields';
import { withMode, type Policy } from '../sandbox/addform';
import { EMPTY_ADVANCED, checkAdvanced } from '../sandbox/advanced';
import type { Add } from '../sandbox/useAdd';
import { EXAMPLES, MORE_EXAMPLES, logSize, startSeconds, type KeepPart, type KeepWhen } from './keep.pure';
import { useLinkWho } from '../../computers/links';
import strings from './strings.en.json';

const AppHint = lazyPanel(() => loadLauncher(), 'AppHint', { fallback: null, failed: 'nothing' });

export interface KeepFormProps {
  add: Add;
  target: Target | null;
  /** The computer's name, '' while it is not known. */
  computer: string;
  open: Partial<Record<KeepPart, boolean>>;
  onOpen: (part: KeepPart, open: boolean) => void;
  /** A name like the one shown that this computer does not have yet. */
  freeName: string;
  /** The send found a program of this name. */
  nameTaken: boolean;
  /** The page's answer to when a start counts as done. */
  startDone?: FaqItem | undefined;
  /** To the rules on who can open this computer's programs. Something typed: the window asks first, as on every way out. */
  onAccess?: (() => void) | undefined;
  /** Opened out of Run a program: back there, with everything typed. */
  onBack?: (() => void) | undefined;
}

export function KeepForm({ add, target, computer, open, onOpen, freeName, nameTaken, startDone, onAccess, onBack }: KeepFormProps) {
  const t = useStrings(strings);
  const np = add.t;
  const { typed, keep, busy, adv, inputOf, onEnter } = add;
  const who = useLinkWho(target?.container.id, typed.ports === 'one' && /^\d+$/.test(typed.port.trim()) ? Number(typed.port) : null, keep && !!open.port);
  const when: KeepWhen = !keep ? 'once' : typed.boot ? 'always' : 'hand';

  // An example's port stays only while its command still names it.
  const lent = useRef('');
  const use = (command: string, port: string) => {
    lent.current = port;
    add.setForm((f) => ({ ...f, command, ports: port ? 'one' : 'none', port }));
    add.setShown(null);
  };
  const type = (command: string) => {
    const gone = lent.current !== '' && !command.includes(lent.current);
    add.setForm((f) => ({ ...f, command, ...(gone && f.ports === 'one' && f.port === lent.current ? { ports: 'none' as const, port: '' } : {}) }));
    if (gone) lent.current = '';
    add.setShown(null);
  };

  const size = logSize(adv.logSizeMb);
  const portAnswer = typed.ports === 'none' ? t('port.none') : typed.ports === 'one' ? typed.port || t('port.missing') : typed.rangeStart && typed.rangeEnd ? t('port.range', { from: typed.rangeStart, to: typed.rangeEnd }) : t('port.missing');

  return (
    <div ref={add.formRef} data-np-form>
      <StartForm>
        {onBack ? <div><LabelAction onPress={onBack} isDisabled={busy}>{t('back')}</LabelAction></div> : null}
        <HeldAdd add={add} overlayId="programs-new-program-dismiss" />
        <StartCards
          label={t('examples')}
          cards={EXAMPLES.map((e) => ({ id: e.id, sign: e.sign, name: t(`ex.${e.id}`), line: t(`ex.${e.id}.d`) }))}
          value={EXAMPLES.find((e) => e.command === typed.command.trim())?.id}
          onChange={(id) => { const e = EXAMPLES.find((x) => x.id === id); if (e) use(e.command, e.port); }}
          isDisabled={busy}
        />
        <StartField>
          <CommandLine
            label={np('np.command')}
            placeholder="bun start"
            value={typed.command}
            onChange={type}
            inputRef={inputOf('command')}
            {...(ENTER_SENDS ? { onKeyDown: onEnter } : {})}
            errorMessage={add.errOf('command')}
            isDisabled={busy}
            end={
              <ActionMenu
                title={t('moreExamples')}
                trigger={<Button variant="ghost" size="sm" isDisabled={busy}>{t('moreExamples')}</Button>}
                items={MORE_EXAMPLES.map((e) => ({ id: e.command, icon: 'terminal' as const, label: e.command, onAction: () => use(e.command, e.port) }))}
              />
            }
          />
          {typed.command.trim() && !busy ? <AppHint target={target} name={typed.name} command={typed.command} onOpened={add.appOpened} /> : null}
        </StartField>
        <StartTwo>
          <Folder add={add} target={target} computer={computer} />
          <Computer isDisabled={busy} />
        </StartTwo>
        <StartField>
          <StartLabel help={<InfoTip subject={t('when')} title={t('when.q')} text={t('when.why')} />}>{t('when')}</StartLabel>
          <StartCards<KeepWhen>
            beside
            label={t('when')}
            value={when}
            onChange={(w) => {
              add.setForm((f) => ({ ...withMode(f, w === 'once' ? 'once' : 'keep', add.policyTouched), boot: w === 'always' }));
              add.setShown(null);
            }}
            isDisabled={busy}
            cards={[
              { id: 'always', sign: 'pulse', name: t('when.always'), line: t('when.always.d') },
              { id: 'hand', sign: 'account', name: t('when.hand'), line: t('when.hand.d') },
              { id: 'once', sign: 'bolt', name: t('when.once'), line: t('when.once.d') },
            ]}
          />
        </StartField>
        <StartFolds>
          <StartFold sign="clock" title={t('stops')} answer={np(`np.policy.${typed.policy}`)} isOpen={!!open.stops} onOpenChange={(o) => onOpen('stops', o)}>
            <SegmentedControl<Policy>
              label={np('np.policy')} fullWidth value={typed.policy} isDisabled={busy}
              onChange={(v) => {
                add.setPolicyTouched(true);
                add.set('policy')(v);
              }}
              items={(['unexpected', 'true', 'false'] as const).map((p) => ({ id: p, label: np(`np.policy.${p}`) }))}
            />
          </StartFold>
          {keep ? (
            <StartFold sign="sign" title={t('port')} answer={portAnswer} isOpen={!!open.port} onOpenChange={(o) => onOpen('port', o)}>
              <PortFields add={add} label={np('np.ports')} />
              <Stack gap={1}>
                <RowNote>{who}</RowNote>
                {onAccess ? <div><Button size="sm" onPress={onAccess} isDisabled={busy}>{t('port.rules')}</Button></div> : null}
              </Stack>
            </StartFold>
          ) : null}
          <StartFold sign="list" title={t('more')} answer={typed.command.trim() && add.form.name ? t('name.is', { name: add.form.name }) : undefined} isOpen={!!open.more} onOpenChange={(o) => onOpen('more', o)}>
            <Stack gap={5}>
              <FormSection label={t('more')}>
                <StartTwo>
                  <StartField>
                    <TextField label={np('np.name')} mono placeholder={keep ? add.form.name : t('name.once')} value={typed.name} onChange={add.set('name')} inputRef={inputOf('name')} onKeyDown={onEnter} errorMessage={add.errOf('name') ?? (nameTaken ? np('np.err.nameTaken') : undefined)} isDisabled={busy} />
                    {nameTaken ? <div><LabelAction onPress={() => add.set('name')(freeName)}>{t('name.use', { name: freeName })}</LabelAction></div> : null}
                    {typed.name.trim() && !busy ? <AppHint target={target} name={typed.name} onOpened={add.appOpened} /> : null}
                  </StartField>
                  <TextField label={t('user')} description={np('np.user.d')} mono value={typed.user} onChange={add.set('user')} inputRef={inputOf('user')} onKeyDown={onEnter} errorMessage={add.errOf('user')} isDisabled={busy} />
                </StartTwo>
                {keep ? <TextField label={t('note')} description={np('np.description.d')} value={adv.description} onChange={add.setA('description')} isDisabled={busy} /> : null}
              </FormSection>
              <StartFolds>
                <StartFold title={np('np.env')} answer={add.env.length ? t('vars.set', { count: add.env.length }) : t('vars.none')} isOpen={!!open.vars} onOpenChange={(o) => onOpen('vars', o)}><EnvFields add={add} labelHidden /></StartFold>
                {keep ? (
                  <>
                    <StartFold title={t('sec.output')} answer={!adv.logs ? t('output.off') : size === null ? t('output.all') : t('output.size', { size })} isOpen={!!open.output} onOpenChange={(o) => onOpen('output', o)}><LogFields add={add} /></StartFold>
                    <StartFold title={t('sec.started')} answer={typed.ports === 'none' ? t('started.after', { n: startSeconds(adv.startSecs) }) : t('started.port')} isOpen={!!open.started} onOpenChange={(o) => onOpen('started', o)}>
                      <NumberTextField label={np('np.startSecs')} description={np('np.startSecs.d')} measure="second" minValue={0} value={adv.startSecs} onChange={add.setA('startSecs')} inputRef={inputOf('startSecs')} onEnter={add.onNumberEnter} errorMessage={add.advErr('startSecs')} isDisabled={busy} />
                      {startDone ? <Why inFold question={np('np.startSecs.q')} faq={{ item: startDone, label: np('np.startSecs.more') }}>{np('np.startSecs.why')}</Why> : null}
                    </StartFold>
                    <StartFold title={t('sec.limits')} answer={!add.sandboxed ? t('limits.none') : add.sbUsed ? np(`sb.ed.preset.${add.sbUsed}`) : t('limits.own')} isOpen={!!open.limits} onOpenChange={(o) => onOpen('limits', o)}><LimitFields add={add} /></StartFold>
                  </>
                ) : null}
              </StartFolds>
            </Stack>
          </StartFold>
        </StartFolds>
      </StartForm>
    </div>
  );
}

/** Where it runs in: the Hub's folder chooser, where a path is walked to, typed or pasted. */
export function Folder({ add, target, computer }: { add: Add; target: Target | null; computer: string }) {
  const t = useStrings(strings);
  const host = useFileChooserHost();
  const user = add.typed.user.trim();
  // Nothing chosen is the account's home folder, and the list opens there.
  const home = user === 'root' ? 'root/' : user ? `home/${user}/` : undefined;
  const value = add.adv.directory ? chooserDir(add.adv.directory) : home;
  return (
    <StartField>
      <StartLabel>{t('folder')}</StartLabel>
      <PickField label={t('folder')} labelHidden errorMessage={add.advErr('directory')}>
        {(field) => (
          <FolderPick
            {...field}
            reads={host.reads}
            computer={target?.container.id ?? null}
            {...(computer ? { computerName: computer } : {})}
            {...(home ? { home } : {})}
            fieldRef={add.inputOf('directory')}
            // The daemon takes only some characters in a program's folder: said here, before one is chosen.
            refuse={(path) => (checkAdvanced({ ...EMPTY_ADVANCED, directory: chooserAbs(path) }, false).some((p) => p.code === 'pathChars') ? t('folder.refused') : null)}
            value={value}
            onChange={(path) => add.setA('directory')(path === home ? '' : chooserAbs(path))}
            isDisabled={add.busy || !target}
          />
        )}
      </PickField>
    </StartField>
  );
}

/** The top bar's computer: another one chosen here is chosen there too. */
function Computer({ isDisabled }: { isDisabled: boolean }) {
  const t = useStrings(strings);
  const shell = useShellData();
  const target = shell.computerId;
  const realm = shell.realmId === 'all' ? null : shell.realms.find((r) => r.id === shell.realmId) ?? null;
  const rows = useMemo(() => shell.computers.map((c) => ({
    ...listedChoice(c, realm && (realm.color ? { name: realm.name, color: realm.color } : { name: realm.name })),
    ...(c.server?.name ? { server: c.server.name } : {}),
  })), [shell.computers, realm]);
  const unread = shell.computers.length === 0 && shell.computersRead !== undefined;
  return (
    <StartField>
    <StartLabel>{t('computer')}</StartLabel>
    <PickField label={t('computer')} labelHidden>
      {(field) => (
        <ComputerPick
          {...field}
          computers={unread && shell.computersRead !== 'unknown' ? undefined : rows}
          value={target ?? undefined}
          onChange={(id) => shell.setComputer?.(id)}
          placeholder={t('computer.pick')}
          isDisabled={isDisabled || !shell.setComputer}
          status={shell.computersRead === 'unknown' && unread ? { error: true, onRetry: shell.retryComputers } : undefined}
        />
      )}
    </PickField>
    </StartField>
  );
}
