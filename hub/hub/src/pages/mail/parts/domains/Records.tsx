// One setup step's DNS records, as a person types them into their DNS provider: each record (named for assistive tech
// by its type and number) opens on one line with its type (and priority for MX) and whether the last check found it, then
// the name and the value beside each other, each a field with its Copy button in sight and named for its record.
import { CopyField, Facts, Row, RowNote, Stack, StatusPill, useStrings } from '@kit';
import type { DnsRecord, Domain } from '../../logic';
import mailStrings from '../../strings.en.json';
import strings from './Domains.strings.en.json';
import s from './Records.module.css';
import { recordsOf, type StepId } from './summary';

/** One step's DNS records: `purpose` says in one plain line what they are for, where the step's own words do not. */
export function StepRecords({ d, step, purpose }: { d: Domain; step: StepId; purpose?: string }) {
  const recs = recordsOf(d, step);
  // A record that went missing on a domain that worked reads "not found", never "not found yet".
  const gone = d.state === 'failing' || d.state === 'lost';
  return (
    <Stack gap={4}>
      {purpose !== undefined && <RowNote>{purpose}</RowNote>}
      {recs.map((r, i) => (
        <Record key={`${r.type}-${r.name}-${r.value}`} r={r} n={recs.length > 1 ? i + 1 : undefined} gone={gone} />
      ))}
    </Stack>
  );
}

function Record({ r, n, gone }: { r: DnsRecord; n: number | undefined; gone: boolean }) {
  const t = useStrings(strings);
  const tm = useStrings(mailStrings);
  const what = n === undefined ? t('rec.title', { type: r.type }) : t('rec.titleNth', { type: r.type, n });
  const said = r.ok ? 'domain.rec.ok' : r.ok === false ? (gone ? 'domain.rec.gone' : 'domain.rec.missing') : 'domain.rec.unknown';
  return (
    <div role="group" aria-label={what}>
      <Stack gap={2}>
        <Row justify="between" gap={4} wrap>
          <Facts
            layout="line"
            items={[
              { label: t('rec.type'), value: r.type },
              ...(r.priority !== undefined ? [{ label: t('rec.priority'), value: String(r.priority) }] : []),
            ]}
          />
          <StatusPill tone={r.ok ? 'ok' : r.ok === false ? 'warn' : 'neutral'} dot>
            {tm(said, { type: r.type })}
          </StatusPill>
        </Row>
        {/* Published in the open DNS and typed or compared by eye: whole, the proof's 32 hex digits too. */}
        <div className={s.pair}>
          <CopyField label={t('rec.host')} value={r.name} published copyName={t('rec.copyName', { what })} />
          <CopyField label={t('rec.value')} value={r.value} published copyName={t('rec.copyValue', { what })} />
        </div>
      </Stack>
    </div>
  );
}
