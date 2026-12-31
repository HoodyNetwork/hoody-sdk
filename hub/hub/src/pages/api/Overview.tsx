// The API page's first screen: the lead with its menu, what to connect, and the endpoints by program.
import { hostEnv } from '@core';
import {
  ActionMenu, AgentHint, Button, CodeBlock, Dialog, ExtLink, Facts, Faq, Link, Row, RowNote, SearchField, Stack, StateBody,
  currentPlatformHosts, openOutside, useGo, useIsPhone, useStrings, useWindow, type AgentHintFacts, type PixelSignName, formatNumber } from '@kit';
import hintStrings from '@kit/widgets/AgentHint.strings.en.json';
import { useMemo, useState } from 'react';
import { Area, LookPage, PageLead, ThingTiles } from '@kit/look';
import type { Catalog } from './catalog';
import { links as keysLinks } from '../keys/links';
import { Connect } from './Connect';
import { pageFaq } from './faq';
import { accountBase } from './logic';
import { serviceWord } from './words';
import strings from './strings.en.json';
import s from './desk.module.css';

const DOCS = 'https://docs.hoody.com/';
/** The OpenAPI description, in the public hoody-sdk repository on GitHub (the page of each file, and the raw address an
 *  importer takes) and as the published hoody-sdk package ships it (its exports map hoody-sdk/openapi.json and
 *  hoody-sdk/openapi.yaml to these files). No Hoody address serves the file itself. */
const SPEC_GITHUB_JSON = 'https://github.com/HoodyNetwork/hoody-sdk/blob/main/generated/openapi.public.json';
const SPEC_GITHUB_YAML = 'https://github.com/HoodyNetwork/hoody-sdk/blob/main/generated/openapi.public.yaml';
const SPEC_RAW_JSON = 'https://raw.githubusercontent.com/HoodyNetwork/hoody-sdk/main/generated/openapi.public.json';
const SPEC_RAW_YAML = 'https://raw.githubusercontent.com/HoodyNetwork/hoody-sdk/main/generated/openapi.public.yaml';
const SPEC_INSTALL = 'npm install hoody-sdk';
const SPEC_JSON = 'cp node_modules/hoody-sdk/generated/openapi.public.json openapi.json';
const SPEC_YAML = 'cp node_modules/hoody-sdk/generated/openapi.public.yaml openapi.yaml';

/** The programs shown first, each with its sign; the rest are behind "Browse all". */
const FIRST: readonly (readonly [id: string, sign: PixelSignName])[] = [
  ['api', 'account'], ['terminal', 'terminal'], ['browser', 'window'], ['agent', 'ai'], ['files', 'folder'],
  ['display', 'screen'], ['exec', 'scripts'], ['sqlite', 'disk'], ['cron', 'schedule'],
];

interface OverviewProps {
  facts: AgentHintFacts;
  catalog: Catalog | undefined;
  failed: unknown;
  retry: () => void;
  resume: boolean;
  browse: () => void;
}

export function Overview({ catalog, failed, retry, browse, facts, resume }: OverviewProps) {
  const t = useStrings(strings);
  const hint = useStrings(hintStrings);
  const go = useGo();
  const web = hostEnv().browserPage === true;
  const phone = useIsPhone();
  const [about, setAbout] = useWindow('about');
  const [spec, setSpec] = useWindow('openapi');
  const [agentOpen, setAgentOpen] = useWindow('api-agent');
  const [q, setQ] = useState('');
  const counts = useMemo(() => {
    const by = new Map<string, number>();
    for (const o of catalog?.ops ?? []) by.set(o.service, (by.get(o.service) ?? 0) + 1);
    return by;
  }, [catalog]);
  // What the tiles leave out, so they and the total in the head add up.
  const others = [...counts].filter(([id]) => !FIRST.some(([first]) => first === id));
  const rest = { programs: others.length, ops: others.reduce((n, [, ops]) => n + ops, 0) };
  const all = catalog && (resume ? t('browse.back') : t('browse', { ops: formatNumber(catalog.counts.ops) }));
  const search = catalog && (
    <SearchField size="toolbar" label={t('list.search')} placeholder={t('list.search')} value={q} onChange={setQ}
      onSubmit={(v) => { if (v.trim()) go(`/api?view=endpoints&q=${encodeURIComponent(v.trim())}`); }} />
  );
  return (
    <LookPage className={s.page}>
      <PageLead
        scene="api"
        title={t('nav')}
        why={t('lead')}
        more={(
          <>
            {all && !phone && <Button literal chip={false} onPress={browse}>{all}</Button>}
            {/* In a browser the menu opens the agent's window; a terminal keeps the control itself. */}
            <AgentHint page="api" facts={facts} {...(web ? { isOpen: agentOpen, onOpenChange: setAgentOpen } : {})} />
            {/* On a phone the menu is the only sign beside the title: a menu never stands inside another one. */}
            <ActionMenu items={[
              ...(all && phone ? [{ id: 'browse', icon: 'search' as const, label: all, onAction: browse }] : []),
              ...(web ? [{ id: 'agent', icon: 'agent' as const, label: hint('hint.label'), onAction: () => setAgentOpen(true) }] : []),
              { id: 'docs', icon: 'book', label: t('link.docs'), external: true, onAction: () => openOutside(DOCS) },
              { id: 'keys', icon: 'key', label: t('link.keys'), onAction: () => go(keysLinks.list) },
              { id: 'about', icon: 'info', label: t('ov.title'), onAction: () => setAbout(true) },
            ]} />
          </>
        )}
      />
      <Faq faq={{ items: pageFaq(t).items }} titleLevel={2} />
      <Connect realm={facts.realm} browse={browse} />
      <Area sign="web" title={t('view.endpoints')} count={catalog?.counts.ops}
        action={<Button variant="secondary" size="sm" onPress={() => setSpec(true)}>{t('spec.title')}</Button>}>
        <StateBody state={catalog ? { kind: 'ready' } : failed ? { kind: 'failed', error: failed, onRetry: retry } : { kind: 'loading' }} primary={undefined}>
          <div className={s.programs}>{search}<ThingTiles label={t('view.endpoints')} items={FIRST.filter(([id]) => counts.has(id)).map(([id, sign]) => ({
            id, sign, name: serviceWord(t, id), words: t('list.count', { count: counts.get(id) ?? 0 }), href: `/api?view=endpoints&service=${id}`,
          }))} />
            {rest.ops > 0 && <Link href="/api?view=endpoints" variant="nav">{t('programs.more', { count: rest.programs, ops: formatNumber(rest.ops) })}</Link>}
          </div>
        </StateBody>
      </Area>
      <Dialog isOpen={about} onOpenChange={setAbout} cancelLabel={t('close')} sign="plug" title={t('ov.title')} why={t('ov.desc')} size="lg">
        {catalog && (
          <Facts layout="spec" columns={1}
            label={t('ov.title')}
            items={[
              { label: t('fact.account'), value: t('fact.accountValue', { base: accountBase(catalog, currentPlatformHosts()) }) },
              { label: t('fact.programs'), value: t('fact.programsValue') },
              { label: t('fact.count'), value: t('fact.countValue', { ops: formatNumber(catalog.counts.ops), services: catalog.services.length }) },
            ]}
          />
        )}
      </Dialog>
      <Dialog isOpen={spec} onOpenChange={setSpec} cancelLabel={t('close')} sign="disk" title={t('spec.title')} why={t('spec.desc')} size="xl">
        <Stack gap={4}>
          {hostEnv().browserPage === true && (
            <Row wrap gap={4}>
              <RowNote>{t('spec.github')}</RowNote>
              <ExtLink url={SPEC_GITHUB_JSON} look="nav">{t('spec.github.json')}</ExtLink>
              <ExtLink url={SPEC_GITHUB_YAML} look="nav">{t('spec.github.yaml')}</ExtLink>
            </Row>
          )}
          <CodeBlock
            header={t('spec.raw')}
            label={t('spec.raw')}
            lang="plain" // reason: two web addresses to paste into an importer, not code to run
            lines={[{ caption: t('spec.raw.json'), code: SPEC_RAW_JSON }, { caption: t('spec.raw.yaml'), code: SPEC_RAW_YAML }]}
          />
          <CodeBlock
            header={t('spec.pkg')}
            label={t('spec.pkg')}
            prompt
            lang="shell"
            lines={[
              { caption: t('spec.cap.install'), code: SPEC_INSTALL },
              { caption: t('spec.cap.json'), code: SPEC_JSON },
              { caption: t('spec.cap.yaml'), code: SPEC_YAML },
            ]}
          />
        </Stack>
      </Dialog>
    </LookPage>
  );
}
