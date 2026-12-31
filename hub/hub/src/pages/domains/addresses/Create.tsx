// Get a free address: a computer (unless the page has one), the app or script it opens, and a name. A create whose answer
// was lost shows here instead of the form: Send again repeats it with its own key and choices, so it never makes two.
import { newKey, useCurrentComputer } from '@core';
import { Band, Beside, Button, Drawer, Facts, Form, FormSection, HeldBand, PageLinkTo, PickerField, RowNote, Stack, useStrings } from '@kit';
import { usePagesOf } from '@kit/pick';
import { useEffect, useState } from 'react';
import { links as billingLinks } from '../../billing/links';
import { useLinkWho, useNewComputer } from '../../computers/links';
import { identTarget, type CreateIdent } from './data';
import { EMPTY_DRAFT, pickedOf, pickIn, targetOfDraft, type OpensDraft } from './draft';
import { NameFields, OpensFields, OpensPairs, nameReady, useApps, useName } from './Fields';
import { targetReserved, type Address } from './logic';
import { ComputerChoice } from '../parts/ComputerChoice';
import strings from './strings.en.json';
import { RefusedBand, useRefused, type AddressChanges } from './use';
import { createOffText, nameOf, needsPlan, noDomainText, opensText, useLimitsNow, type Computers } from './words';

/** What the drawer opens with: a page's own computer (no picker then), and one of its apps. */
export interface CreateAsk { readonly computer?: string; readonly port?: number }

export function CreateDrawer({ ask, changes, computers, onClose, onMade }: {
  ask: CreateAsk; changes: AddressChanges; computers: Computers; onClose: () => void; onMade: (a: Address) => void;
}) {
  const t = useStrings(strings);
  const pages = usePagesOf();
  const now = useLimitsNow();
  const domains = now.limits?.domains ?? [];
  const [chosen, setChosen] = useState<string | undefined>(ask.computer);
  // Until one is picked: the only computer, or the one open in the Hub.
  const current = useCurrentComputer()?.container.id;
  // The first computer and app shown stay: a later read that knows more must not swap what is about to become public.
  const [first, setFirst] = useState<{ readonly computer: string; readonly pick: string | null } | null>(null);
  const pickable = computers.choices.filter((c) => !c.disabledReason);
  const computerId = chosen ?? first?.computer ?? (computers.loading || computers.ownersReading ? undefined : pickable.length === 1 ? pickable[0]! : pickable.find((c) => c.id === current))?.id;
  const computer = computerId ? computers.byId.get(computerId) : undefined;
  const { apps, reading } = useApps(computer);
  const [start] = useState<OpensDraft>(() => (ask.port === undefined ? EMPTY_DRAFT : { ...EMPTY_DRAFT, pick: String(ask.port), port: String(ask.port) }));
  const [own, setDraft] = useState<OpensDraft>(start);
  const firstPick = computer && !reading ? pickedOf(EMPTY_DRAFT, apps) : null;
  useEffect(() => {
    if (computerId) setFirst((f) => (f?.computer !== computerId ? { computer: computerId, pick: firstPick } : f.pick === null && firstPick !== null ? { ...f, pick: firstPick } : f));
  }, [computerId, firstPick]);
  const draft = own.pick === null && first?.pick && first.computer === computerId ? pickIn(own, first.pick) : own;
  const name = useName(domains, now.nameAt);
  const [shown, setShown] = useState(false);
  const refused = useRefused();
  const { create } = changes;
  const retry = create.held[create.held.length - 1];
  const sent = retry ? (retry.identity as CreateIdent) : null;
  const target = targetOfDraft(draft, apps);
  const who = useLinkWho(computerId, target === null ? null : target.protocol === 'exec' ? 'kit' : target.protocol === 'https' ? { https: target.port } : target.port);
  const blocked = createOffText(t, now);
  /** The plan stands in the way: it is full, or no domain takes an address of it. */
  const plan = needsPlan(domains) || (now.full && !noDomainText(t, domains));
  const settle = (asked: { readonly domain: string; readonly label: string }, r: Awaited<ReturnType<typeof create.run>>): void => {
    if (r.outcome === 'done') {
      refused.clear();
      return r.data ? onMade(r.data) : onClose();
    }
    // As typed, so it is checked: the field then says whether it is the person's own address, before they make a second one.
    if (r.outcome === 'failed' && r.code === 'ADDRESS_NAME_TAKEN') {
      name.setDomain(asked.domain);
      name.setLabel(asked.label);
    }
    refused.settle(t('fail.create'), r);
  };
  const send = async () => {
    if (blocked !== undefined || create.running) return;
    setShown(true);
    if (!computerId || !target || targetReserved(target) || !nameReady(name)) return;
    const asked = { domain: name.domain, label: name.label };
    settle(asked, await create.run({ computerId, target, ...asked, key: newKey(), press: newKey() }));
  };
  const sendAgain = async () => {
    if (!sent || !retry?.key) return;
    // The form may have another suggestion by now: what was sent counts.
    const asked = { domain: sent.d, label: sent.l };
    settle(asked, await create.run({ computerId: sent.c, target: identTarget(sent), ...asked, key: retry.key, press: newKey() }));
  };
  const here = ask.computer !== undefined;
  const dirty = !sent && ((!here && chosen !== undefined) || JSON.stringify(own) !== JSON.stringify(start) || !name.untouched);
  const pick = (id: string) => { setChosen(id); setDraft(EMPTY_DRAFT); };
  const adding = useNewComputer(pick);
  return (
    <>
    <Drawer
      resizeKey="addresses-create"
      overlayId="addresses-create"
      size="sm"
      height="fit"
      isOpen
      onOpenChange={(o) => (o ? undefined : onClose())}
      sign="web"
      title={t('new.title')}
      subtitle={here ? `${t('new.subHere', { name: nameOf(t, computers.byId, ask.computer!) })} ${who}` : who}
      dirty={dirty}
      {...(create.running ? {} : { guardParams: ['new'] })}
      busy={create.running}
      // The plan has its own band, with the way out; a name says what is wrong at its field.
      reason={
        sent ? t(refused.shown?.r.code === 'ADDRESS_LIMIT_REACHED' ? 'new.startOver' : 'new.againNote') : plan ? undefined
          : blocked
            ?? (computerId === undefined ? t('need.computer')
              : target === null && !reading ? t('need.opens')
                : targetReserved(target) ? t('need.port')
                  : undefined)
      }
      primary={sent ? (
        <Button variant="primary" busy={create.running} isDisabled={!retry?.key} disabledReason={t('act.running')} onPress={() => void sendAgain()}>{t('new.again')}</Button>
      ) : (
        <Button variant="primary" busy={create.running} isDisabled={blocked !== undefined} disabledReason={blocked} onPress={() => void send()}>{t('new.go')}</Button>
      )}
    >
      <Form layout="bare" busy={create.running} onSubmit={() => void (sent ? sendAgain() : send())}>
        <Stack gap={4}>
          {changes.held.filter((h) => h.address === null).map((h) => (
            <HeldBand key={h.key} text={h.text} readOnly={false} onCheck={h.check} onDismiss={h.stop} overlayId="addresses-held-new" inFlight={h.checking} attempt={h.key} />
          ))}
          <RefusedBand refused={refused.shown} onDismiss={refused.clear} />
          {sent ? (
            <Facts
              layout="spec"
              label={t('new.title')}
              items={[
                { label: t('col.address'), value: `${sent.l}.${sent.d}` },
                { label: t('col.opens'), value: opensText(t, identTarget(sent)) },
                { label: t('col.computer'), value: nameOf(t, computers.byId, sent.c), href: computers.byId.has(sent.c) ? pages.computer({ id: sent.c, name: nameOf(t, computers.byId, sent.c) }) : undefined },
              ]}
            />
          ) : (
            <>
              {!plan && now.limits ? <RowNote>{now.limits.used === null ? t('limit.lineTotal', { total: now.limits.total }) : t('limit.room', { used: now.limits.used, total: now.limits.total })}</RowNote> : null}
              {plan && !refused.shown ? (
                <Band tone="neutral" icon="info" actions={<PageLinkTo href={billingLinks.plans}>{t('limit.plans')}</PageLinkTo>}>{blocked}</Band>
              ) : null}
              <FormSection>
                <OpensPairs>
                {here ? null : (
                  <PickerField label={t('f.computer')} errorMessage={shown && computerId === undefined ? t('need.computer') : undefined}>
                    <ComputerChoice
                      label={t('f.computer')}
                      computers={computers.loading ? undefined : computers.choices}
                      more={computers.more}
                      value={computerId}
                      onChange={pick}
                      add={adding.add}
                      placeholder={t('f.computerPick')}
                      status={computers.failed ? { error: computers.error, onRetry: computers.retry } : undefined}
                    />
                  </PickerField>
                )}
                <OpensFields computer={computer} apps={apps} reading={reading} draft={draft} onChange={setDraft} shown={shown} />
                </OpensPairs>
                <NameFields name={name} domains={domains} shown={shown} />
              </FormSection>
            </>
          )}
        </Stack>
      </Form>
    </Drawer>
    <Beside panel={adding.panel} />
    </>
  );
}
