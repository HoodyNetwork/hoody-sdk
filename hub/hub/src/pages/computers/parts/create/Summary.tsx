// A closing review of a complete choice, in normal flow at the end of the form (never pinned over the fields): the
// computer itself (mark, name, system), then where it runs and how big that server is, then the project and realms,
// then what comes with it, folded. Server capacity lives with the server, each recovery action with its field.
import { Disclosure, Facts, FormSection, SignText, MarkCell, Row, RowNote, Stack, Tag, useStrings, type Fact, type IconName } from '@kit';
import { hostEnv } from '@core';
import { computerColor, serverWords, serverCpuKind, sizeText } from '../../logic';
import strings from '../../strings.en.json';
import type { Server } from '../../types';
import { Flag, RealmDot } from '../Bits';
import { MachineMark } from '../MachineMark';
interface Named { name: string; color?: string | undefined }

type Props = {
  name: string;
  color?: string | undefined;
  server: Server;
  project: Named;
  /** The realms the computer will be in (the host realm first, then any picked in More options). */
  realms?: readonly Named[] | undefined;
} & (
  | { copyOf: string }
  | { copyOf?: undefined; kit: boolean; dev: boolean; ai: boolean }
);

function Included({ kit, dev, ai }: { kit: boolean; dev: boolean; ai: boolean }) {
  const t = useStrings(strings);
  const comes: { icon: IconName; label: string }[] = [
    ...(kit ? ([
      { icon: 'terminal', label: t('program.terminal') },
      { icon: 'display', label: t('program.screen') },
      { icon: 'kit-files', label: t('program.files') },
      { icon: 'browser', label: t('program.browser') },
      { icon: 'agent', label: t('create.inc.agent') },
    ] as const) : []),
    { icon: 'link', label: t('create.inc.links') },
    ...(dev ? ([{ icon: 'hoody-code', label: t('create.inc.dev') }] as const) : []),
    ...(ai ? ([{ icon: 'hoody-ai', label: t('create.ai') }] as const) : []),
  ];
  return (
    <Disclosure heading={false} title={t('create.sum.comes')}>
      <Row gap={2} wrap>
        {comes.map(({ icon, label }) => (
          <Tag key={icon} sign={{ icon }}>{label}</Tag>
        ))}
      </Row>
    </Disclosure>
  );
}

export function Summary(p: Props) {
  const t = useStrings(strings);
  const { name, server, project } = p;
  const shown = serverWords(server);
  const city = server.place?.split(',')[0] || t('create.placeUnknown');
  const size = sizeText({ cores: server.cpu ?? null, ramGb: server.ram ?? null, kind: serverCpuKind(server) }, t);
  const realms = p.realms ?? [];
  // In the browser the fields above say it, so the whole of it is one line.
  if (hostEnv().browserPage === true) {
    const line = [name, p.copyOf === undefined ? t('create.imageFixed') : t('create.copyFiles', { name: p.copyOf }), city, size, project.name, ...realms.map((r) => r.name)];
    return <RowNote sign={{ computer: p.color }}><bdi>{[...new Set(line.filter(Boolean))].join(' · ')}</bdi></RowNote>;
  }
  // A spec row puts its value at the row's end: each value is one Row justified there.
  const facts: Fact[] = [
    { label: t('field.server'), value: <Row justify="end"><Flag cc={server.cc}><bdi>{[shown.label, !shown.includesCity && city, !shown.includesSize && size].filter(Boolean).join(' · ')}</bdi></Flag></Row> },
    { label: t('field.project'), value: <Row justify="end"><SignText sign={{ colour: computerColor(project) ?? undefined }}>{project.name}</SignText></Row> },
    ...(realms.length > 0 ? [{
      label: t(realms.length > 1 ? 'create.realms' : 'create.realm'),
      value: (
        <Row gap={3} justify="end" wrap>
          {realms.map((r) => <Row key={r.name} gap={1}><RealmDot color={r.color} />{r.name}</Row>)}
        </Row>
      ),
    }] : []),
  ];
  return (
    <FormSection title={t('create.sum.label')}>
      <Row gap={3}>
        <MachineMark item={{ name, ...(p.color ? { color: p.color } : {}) }} large />
        <Stack gap={0}>
          <MarkCell gutter={false} weight="strong">{name}</MarkCell>
          {p.copyOf === undefined
            ? <RowNote sign={{ icon: 'linux' }}>{t('create.imageFixed')}</RowNote>
            : <RowNote>{t('create.copyFiles', { name: p.copyOf })}</RowNote>}
        </Stack>
      </Row>
      <Facts layout="spec" columns={1} items={facts} />
      {p.copyOf === undefined ? (
        <>
          {!p.kit && <RowNote>{t('create.inc.bare')}</RowNote>}
          <Included kit={p.kit} dev={p.dev} ai={p.ai} />
        </>
      ) : null}
    </FormSection>
  );
}
