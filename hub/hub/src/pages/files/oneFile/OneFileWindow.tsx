// The window of a link to one file: who could open it, how long it works, the links made so far, and taking one back. The app mounts it
// once (shell/OneFileSlot.tsx); a menu opens it through kit/path/oneFileAsk.ts.
//
//   - Who can open it is the sentence of every link (computers/linkWho), from the computer's own rules. On a private computer that is
//     nobody, and the way to the rules stands beside it, before a link is made.
//   - Nothing is made by opening the window. A make or a take-back whose answer got lost says so, with Check again, also in a window
//     opened later (core keeps the send), and is never resent by itself. When a check proves nothing there is a way on: a take-back can
//     be sent anew, for it names one link by its id and a second one changes nothing; a make only through the kit's warned Stop tracking.
//   - One button is the next step: the access rules while nobody could open a link, else copying the link just made, else making one.
//   - Only links that still open are listed: an ended one shows nothing any more, and the API removes it by itself.
import { useState } from 'react';
import { computerHref, computerSel, type SourceResult } from '@core';
import { Button, CopyButton, CopyField, Dialog, ItemList, LinkButton, Notice, OutcomeBanner, Row, SegmentedControl, Stack, StatusPill, SubSection, formatDateTime, useNow, useStrings, type ItemProps } from '@kit';
import { nameOf } from '@kit/path/links.pure';
import { heldHere, LASTS, openLinks, type Lasts, type OneFileLink } from '@kit/path/oneFile.pure';
import { makeFull, useFileId, useMakeLink, useOneFileLinks, useTakeLink } from '@kit/path/oneFile';
import type { OneFileAsk } from '@kit/path/oneFileAsk';
import { openOutside } from '@kit/states/openOutside';
import { useLinkCan, useLinkWho } from '../../computers/links';
import strings from './oneFile.strings.en.json';

const refusedOf = (r: SourceResult<unknown> | undefined): boolean => r?.outcome === 'failed' || r?.outcome === 'not_sent';

/** One change that may have gone through. `again`: offered once a check has proved nothing. */
function Unsure({ hold, body, onCheck, onStop, again }: { hold: string; body: string; onCheck: () => Promise<boolean>; onStop?: () => Promise<boolean>; again?: { label: string; press: () => Promise<unknown> } }) {
  const [state, setState] = useState<'new' | 'busy' | 'checked'>('new');
  const run = (f: () => Promise<unknown>) => { setState('busy'); void f().catch(() => false).then(() => setState('checked')); };
  return (
    <OutcomeBanner kind="pending" body={body} attempt={hold} checking={state === 'busy'} onCheck={() => run(onCheck)}
      {...(onStop ? { onDismiss: () => run(onStop) } : {})}
      {...(again && state === 'checked' ? { actions: <Button size="sm" variant="secondary" tone="danger" onPress={() => run(again.press)}>{again.label}</Button> } : {})} />
  );
}

export function OneFileWindow({ ask, onClose }: { ask: OneFileAsk; onClose: () => void }) {
  const t = useStrings(strings);
  const { target, path, name } = ask;
  const computer = target.container.id;
  const who = useLinkWho(computer, 'kit'), can = useLinkCan(computer, 'kit');
  const now = useNow(true, 30_000);
  const list = useOneFileLinks(computer, true);
  const file = useFileId(target, path, true);
  const make = useMakeLink();
  const take = useTakeLink();
  const [lasts, setLasts] = useState<Lasts>('day');
  // The link just made stands first: it is the one the person came for.
  const made = make.data?.data?.id;
  const open = openLinks(list.data, now, path), mine = [...open.filter((l) => l.id === made), ...open.filter((l) => l.id !== made)];
  const next = can === 'nobody' ? 'rules' : mine.some((l) => l.id === made) ? 'copy' : 'make';
  const others = openLinks(list.data, now).filter((l) => l.path !== path);
  const status = file.isError ? (file.error as { status?: unknown } | null)?.status : undefined;
  const no = status === 404 ? t('no.missing') : status === 400 ? t('no.kind') : file.isError || (file.isSuccess && !file.data) ? t('no.read', { name }) : null;

  const until = (l: OneFileLink) => t('until', { time: formatDateTime(l.until) });
  const taking = (l: OneFileLink) => take.isPending && take.variables?.id === l.id;
  const back = (l: OneFileLink) => take.mutate({ computer, id: l.id, path: l.path });
  // Core keeps a send whose answer got lost, whichever window made it.
  const makes = make.held().filter((h) => heldHere(h.identity, computer)?.path === path);
  const takes = take.held().flatMap((h) => { const link = heldHere(h.identity, computer); return link ? [{ held: h, link }] : []; });
  const unsure = (l: OneFileLink) => takes.some((x) => x.link.id === l.id);
  const waits = makes.length > 0;
  const row = (l: OneFileLink): ItemProps => ({
    id: l.id, title: nameOf(l.path), mono: true, meta: [until(l)],
    actions: {
      inline: [{ id: 'take', label: t('take'), name: t('take.what', { file: nameOf(l.path) }), tone: 'danger', busy: taking(l), ...(unsure(l) ? { disabledReason: t('unsure.first') } : {}), onPress: () => back(l) }],
      menu: [{ id: 'copy', label: t('copy'), icon: 'copy', copy: l.url, onAction: () => undefined }, { id: 'open', label: t('open'), icon: 'external', onAction: () => void openOutside(l.url) }],
    },
  });

  return (
    <Dialog sign="folder" size="lg" overlayId="files-one-file" isOpen onOpenChange={(open) => { if (!open) onClose(); }}
      title={t('title')} body={t('what', { file: nameOf(path), name })} cancelLabel={t('close')}
      {...(no ? {} : {
        primaryLabel: t('make'), primaryIcon: 'link' as const, primaryVariant: next === 'make' ? 'primary' as const : 'secondary' as const, busy: make.isPending, primaryDisabled: !file.data || !list.data || waits, primaryDisabledReason: waits ? t('unsure.first') : list.isError ? t('unread') : t('checking'),
        onPrimary: () => { if (file.data) make.mutate({ computer, path, file: file.data, until: new Date(Date.now() + LASTS[lasts]).toISOString() }); },
      })}>
      <Stack gap={4}>
        <Row wrap justify="between">
          {can === 'nobody' ? <Notice level="warn" inline>{who}</Notice> : <p>{who}</p>}
          <LinkButton size="sm" variant={next === 'rules' ? 'primary' : 'secondary'} icon="lock" href={`${computerHref(computerSel({ id: computer, name }))}&tab=permissions`} onPress={onClose}>{t('rules')}</LinkButton>
        </Row>
        {no ? <OutcomeBanner kind="failed" title={no} body={null} /* noDetails: Files said why this file can have no link */ /> : (
          <SegmentedControl<Lasts> label={t('lasts')} showLabel info={t('ends.more')} description={t('ends')} value={lasts} onChange={setLasts}
            items={(['hour', 'day', 'week'] as const).map((id) => ({ id, label: t(`lasts.${id}`) }))} />
        )}
        {makes.map((h) => (
          <Unsure key={h.hold} hold={h.hold} body={t('unsure.make')} onCheck={() => make.readBack({ hold: h.hold })} onStop={() => make.dismissHeld(h)} />
        ))}
        {refusedOf(make.data) && (makeFull(make.data)
          ? <OutcomeBanner kind="failed" title={t('full')} body={t('full.do')} /* noDetails: the limit, in the page's words */ onDismiss={() => make.reset()} />
          : <OutcomeBanner kind="failed" error={make.data} attempt={make.data} onDismiss={() => make.reset()} />)}
        {takes.map(({ held, link }) => (
          <Unsure key={held.hold} hold={held.hold} body={t('unsure.take', { file: nameOf(link.path) })} onCheck={() => take.readBack({ hold: held.hold })}
            again={{ label: t('take.again'), press: async () => { if (await take.dismissHeld(held)) take.mutate({ computer, id: link.id, path: link.path }); } }} />
        ))}
        {refusedOf(take.data) && <OutcomeBanner kind="failed" error={take.data} attempt={take.data} onDismiss={() => take.reset()} />}
        {(mine.length > 0 || !list.data) && (
          <SubSection title={t('mine')} state={list.data ? { kind: 'ready' } : list.isPending ? { kind: 'loading', rows: 1 } : { kind: 'failed', error: list.error, onRetry: () => void list.refetch() }}>
            <Stack gap={3}>
              {mine.map((l) => (
                <Stack key={l.id} gap={1}>
                  <Row wrap justify="between">
                    <Row>{l.id === made && <StatusPill tone="ok">{t('new')}</StatusPill>}<span>{until(l)}</span></Row>
                    <Row>
                      {l.id === made && <CopyButton text={l.url} label={t('copy')} withLabel variant={next === 'copy' ? 'primary' : 'secondary'} />}
                      <Button size="sm" variant="secondary" tone="danger" busy={taking(l)} isDisabled={unsure(l)} disabledReason={t('unsure.first')} aria-label={t('take.what', { file: nameOf(path) })} onPress={() => back(l)}>{t('take')}</Button>
                    </Row>
                  </Row>
                  <CopyField value={l.url} {...(l.id === made ? { noCopy: true } : { copyName: t('copy') })} />
                </Stack>
              ))}
            </Stack>
          </SubSection>
        )}
        {others.length > 0 && <SubSection title={t('others', { name })} state={{ kind: 'ready' }}><ItemList label={t('others', { name })} items={others.map(row)} /></SubSection>}
      </Stack>
    </Dialog>
  );
}
