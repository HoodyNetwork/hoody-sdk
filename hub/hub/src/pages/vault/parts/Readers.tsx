// "Who can open it": you, then the keys that can read this vault, last used first, each with its last use and one press to pause it.
import { Button, Link, LinkButton, Skeleton, TextButton, When, usePageLink, useStrings } from '@kit';
import { Area, Rows, StateWord, Term, ThingRow } from '@kit/look';
import { links as keys } from '../../keys/links';
import type { Partition } from '../logic';
import { useReaders, useStopReader, type Reader } from '../readers';
import strings from '../strings.en.json';

const SHOWN = 4;

/** `sealed`: the entry is encrypted, so a key reads only its encrypted text (the API hands out what is stored). */
export function Readers({ partition, name, sealed = false }: { partition: Partition; name: string; sealed?: boolean }) {
  const t = useStrings(strings);
  const linked = usePageLink('keys');
  const { readers, truncated, error, pending, retry } = useReaders(partition);
  const stop = useStopReader();
  // One that ended or no longer works opens nothing: it is neither listed nor counted here, "All keys" leads to it. A paused
  // one stays, so a pause pressed here can be taken back here.
  const able = readers?.filter((r) => r.state === 'active' || r.state === 'paused');
  const shown = able?.slice(0, SHOWN);
  const rest = able && shown ? able.length - shown.length : 0;
  return (
    <Area
      sign="key"
      title={t('readers.title')}
      action={readers && <Term tip={t('readers.tip', { name })}>{t('readers.count', { count: readers.filter((r) => r.state === 'active').length })}</Term>}
      foot={
        linked && (
          <>
            <LinkButton href={keys.create} size="sm" icon="plus">{t('readers.new')}</LinkButton>
            <Link href={keys.list}>{rest > 0 ? t('readers.more', { count: rest }) : t('readers.all')}</Link>
          </>
        )
      }
    >
      <Rows label={t('readers.title')}>
        <ThingRow sign="account" name={t('readers.you')} line={t('readers.youSub')} />
        {shown?.map((r) => <ReaderRow key={r.id} r={r} stop={stop} linked={Boolean(linked)} />)}
      </Rows>
      {sealed && !!shown?.length && <span>{t('readers.sealed')}</span>}
      {pending && !error && <Skeleton rows={3} variant="list" />}
      {readers?.length === 0 && <span>{t('readers.none')}</span>}
      {truncated && <span>{t('readers.cut')}</span>}
      {error && !readers ? <span>{t('readers.error')} <TextButton onPress={retry}>{t('readers.retry')}</TextButton></span> : null}
    </Area>
  );
}

function ReaderRow({ r, stop, linked }: { r: Reader; stop: ReturnType<typeof useStopReader>; linked: boolean }) {
  const t = useStrings(strings);
  const going = stop.going.has(r.id);
  const end = stop.ended.get(r.id);
  const line = end ? (
    <span role="status">{t(`readers.end.${end}`)}</span>
  ) : r.state !== 'active' ? (
    <StateWord tone={r.state === 'paused' ? 'off' : 'bad'} label={t(`readers.state.${r.state}`)} />
  ) : r.usedAt ? (
    <>{t('readers.used')} <When at={r.usedAt} /></>
  ) : (
    t('readers.unused')
  );
  return (
    <ThingRow
      sign={r.agent ? 'bot' : 'key'}
      name={r.name}
      {...(r.stored ? { hint: r.stored } : {})}
      {...(linked ? { href: keys.item(r.handle) } : {})}
      line={line}
      actions={
        r.press && end !== 'pending' ? (
          <Button size="sm" chip={false} isDisabled={going} aria-label={t(`readers.${r.press}Name`, { name: r.name })} onPress={() => void stop.press(r)}>
            {going ? t('readers.going') : t(`readers.${r.press}`)}
          </Button>
        ) : undefined
      }
    />
  );
}
