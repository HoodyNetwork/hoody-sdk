// The Guide owns the long walkthroughs. Keep these short first steps in sync with its Connect,
// Skills and Build examples. The same read-only task works from the agent, CLI, SDK and HTTP.
import {
  AnatomySection, Button, CodeBlock, ExtLink, LinkButton, PageLinkTo, PickCard,
  Row, RowNote, Stack, Switch, Track, TrackStep, cliCommand, currentPlatformHosts, platformText,
  useContainerNarrow, usePageLink, useSearchParam, useStrings,
  type AgentHintFacts, type IconName,
} from '@kit';
import { useRef, useState } from 'react';
import { links as bots } from '../bots/links';
import { HoodyAiExplainer } from '../computers/links';
import { links as guide } from '../guide/links';
import { links as keys } from '../keys/links';
import strings from './strings.en.json';
import s from './api.module.css';

const WAYS = [
  { id: 'coding', icon: 'agent' },
  { id: 'chat', icon: 'sparkle' },
  { id: 'cli', icon: 'terminal' },
  { id: 'sdk', icon: 'file-code' },
  { id: 'http', icon: 'hoody-api' },
  { id: 'mcp', icon: 'bot' },
  // For a computer's own programs: Hoody AI's OpenAI-compatible endpoint, no key (the computers page's explainer).
  { id: 'ai', icon: 'hoody-ai' },
] as const satisfies readonly { id: string; icon: IconName }[];

type Way = (typeof WAYS)[number]['id'];
type Setup = { realm: AgentHintFacts['realm']; browse: () => void };

const SKILL_URL = 'npx skills add https://hoody.com/SKILLS/SKILL.md';
const SKILL_REPO = 'npx skills add HoodyNetwork/hoody-sdk';
const CURL = 'curl -H "Authorization: Bearer $HOODY_TOKEN" https://api.hoody.com/api/v1/computers/';
const SDK = `import { HoodyClient } from 'hoody-sdk';

const hoody = new HoodyClient({
  baseURL: 'https://api.hoody.com',
  token: process.env.HOODY_TOKEN
});
console.log(await hoody.api.computers.list());`;

/** Renders the Connect ways rail and the selected tool's setup steps. */
export function Connect({ realm, browse }: Setup) {
  const t = useStrings(strings);
  const [param, setWay] = useSearchParam('setup');
  const way = WAYS.find(({ id }) => id === param)?.id ?? 'coding';
  const root = useRef<HTMLDivElement>(null);
  const compact = useContainerNarrow(720, root);
  return (
    <div ref={root} className={s.connect}>
      <div role="group" aria-label={t('ways')} className={s.methods}>
        {WAYS.map(({ id, icon }) => (
          <PickCard
            key={id}
            title={t(`setup.${id}`)}
            note={compact ? undefined : t(`setup.${id}.note`)}
            endIcon={icon}
            isSelected={way === id}
            onPress={() => setWay(id, { keepScroll: true })}
          />
        ))}
      </div>
      <SetupPanel way={way} realm={realm} browse={browse} />
    </div>
  );
}

function SetupPanel({ way, realm, browse }: Setup & { way: Way }) {
  const t = useStrings(strings);
  const hosts = currentPlatformHosts();
  const hasGuide = usePageLink('guide');
  const hasKeys = usePageLink('keys');
  const [docs, setDocs] = useState(false);
  const topic = way === 'coding' ? 'agent' : way;
  const title = t(`${topic}.title`);
  const destination = way === 'coding' ? guide.section('skills')
    : way === 'mcp' ? guide.section('bots') : guide.door(way === 'chat' ? 'ai' : way);
  const scope = !realm ? t('key.pick') : realm.name ? t('key.realm', { realm: realm.name }) : t('key.current');
  const keyHref = hasKeys?.kind === 'hub' ? keys.create : hasKeys?.href;
  const newKey = keyHref && <LinkButton href={keyHref} variant="primary" icon="key" chip={false}>{t('key.create')}</LinkButton>;
  const access = (
    <TrackStep id="key" state={way === 'http' ? 'now' : 'later'} name={t('key.title')} why={scope}>
      <Row wrap gap={3}>
        {newKey}
        <div className={s.keyInfo}>
          <RowNote>{way === 'coding' ? t('agent.note') : t('key.env')}</RowNote>
        </div>
      </Row>
    </TrackStep>
  );
  const list = t('try.list');
  const installers = new URL('/?source=hub', `https://${hosts.install}`).href;
  return (
    <AnatomySection
      id="agent"
      state={{ kind: 'ready' }}
      title={title}
      headingStyle="feature"
      description={way === 'coding' ? t('agent.desc') : way === 'chat' ? t('chat.desc') : way === 'cli' ? t('cli.desc')
        : way === 'sdk' ? t('sdk.desc') : way === 'http' ? t('http.desc') : way === 'ai' ? t('ai.desc') : t('mcp.desc')}
      actions={hasGuide && topic !== 'ai' ? { secondary: [{ id: 'guide', label: t(`${topic}.guide`), href: destination }] } : undefined}
    >
      {way === 'coding' ? (
        <Track flat open={null} label={title}>
          <TrackStep state="now" id="install" name={t('skill.step')}>
            <Stack gap={2}>
              <CodeBlock label={t('agent.install')} lang="shell" prompt wrap code={docs ? SKILL_REPO : platformText(SKILL_URL, hosts)} />
              <Switch label={t('skill.docs')} isSelected={docs} onChange={setDocs} />
            </Stack>
          </TrackStep>
          {access}
          <TrackStep state="later" id="prompt" name={t('try.prompt')}>
            <CodeBlock lang="plain" label={t('try.prompt')} wrap code={t('try.message')} // reason: a prompt to paste into the agent
            />
          </TrackStep>
        </Track>
      ) : way === 'chat' ? (
        <Track flat open={null} label={title}>
          <TrackStep state="now" id="paste" name={t('chat.paste')}>
            <CodeBlock lang="plain" label={t('chat.paste')} wrap code={platformText('@https://hoody.com Connect to Hoody', hosts)} // reason: a chat message
            />
          </TrackStep>
          <TrackStep state="later" id="approve" name={t('chat.approve')} why={t('chat.code')} />
          <TrackStep state="later" id="ask" name={t('chat.ask')}>
            <CodeBlock lang="plain" label={t('chat.ask')} wrap code={t('chat.prompt')} // reason: a chat message
            />
          </TrackStep>
        </Track>
      ) : way === 'cli' ? (
        <Track flat open={null} label={title}>
          <TrackStep state="now" id="install" name={t('cli.install')}>
            <Stack gap={2}>
              <CodeBlock label={t('cli.install')} lang="shell" prompt wrap code="npm install -g hoody-sdk" />
              <ExtLink url={installers} look="nav">{t('cli.native')}</ExtLink>
            </Stack>
          </TrackStep>
          <TrackStep state="later" id="login" name={t('cli.login')}>
            <Stack gap={2}>
              <CodeBlock label={t('cli.login')} lang="shell" prompt wrap code={cliCommand('login', hosts)} />
              <Row gap={1} wrap><RowNote>{t('cli.key')}</RowNote><PageLinkTo href={keys.create}>{t('key.create')}</PageLinkTo></Row>
            </Stack>
          </TrackStep>
          <TrackStep state="later" id="list" name={list}>
            <CodeBlock label={list} lang="shell" prompt wrap code={cliCommand('computers list', hosts)} />
          </TrackStep>
        </Track>
      ) : way === 'sdk' ? (
        <Track flat open={null} label={title}>
          <TrackStep state="now" id="install" name={t('sdk.install')}>
            <CodeBlock label={t('sdk.install')} lang="shell" prompt wrap code="npm install hoody-sdk" />
          </TrackStep>
          {access}
          <TrackStep state="later" id="list" name={list}>
            <CodeBlock label={list} lang="js" wrap code={platformText(SDK, hosts)} />
          </TrackStep>
        </Track>
      ) : way === 'http' ? (
        <Track flat open={null} label={title}>
          {access}
          <TrackStep state="later" id="request" name={t('http.request')}>
            <CodeBlock label={list} lang="shell" prompt wrap code={platformText(CURL, hosts)} />
          </TrackStep>
          <TrackStep state="later" id="next" name={t('http.next')}>
            <Row><Button onPress={browse} iconEnd="arrow-right">{t('view.endpoints')}</Button></Row>
          </TrackStep>
        </Track>
      ) : way === 'ai' ? (
        <HoodyAiExplainer />
      ) : (
        <Track flat open={null} label={title}>
          <TrackStep state="now" id="bot" name={t('mcp.bot')}>
            <PageLinkTo href={bots.list}>{t('mcp.open')}</PageLinkTo>
          </TrackStep>
          <TrackStep state="later" id="key" name={t('mcp.key')} why={t('mcp.access')} />
          <TrackStep state="later" id="address" name={t('mcp.address')} why={t('mcp.replace')}>
            <CodeBlock lang="plain" label={t('mcp.address')} wrap code="https://<label>.hoody.bot/mcp" // reason: Bot address template
            />
          </TrackStep>
        </Track>
      )}
    </AnatomySection>
  );
}
