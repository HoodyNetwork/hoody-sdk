// "What do you want to connect?": seven choices and the steps for the selected one. The Guide owns the long
// walkthroughs. Keep these short first steps in sync with its Connect, Skills and Build examples. The same read-only task
// works from the agent, CLI, SDK and HTTP.
import {
  Button, CopyButton, ExtLink, LinkButton, PageLinkTo, PixelSign, ProviderMark, Switch, cliCommand, currentPlatformHosts, platformText,
  usePageLink, useSearchParam, useStrings,
  type AgentHintFacts, type PixelSignName,
} from '@kit';
import { providers } from '@core';
import { Area } from '@kit/look';
import { useState, type ReactNode } from 'react';
import { toolSign } from '@kit/look/toolSigns';
import { links as bots } from '../bots/links';
import { links as guide } from '../guide/links';
import { links as keys } from '../keys/links';
import { CodeScreen } from './CodeScreen';
import { GuideWay, Ways } from './Ways';
import strings from './strings.en.json';
import s from './desk.module.css';

const WAYS = [
  { id: 'coding', sign: toolSign('coding') },
  { id: 'chat', sign: toolSign('chat') },
  { id: 'cli', sign: toolSign('cli') },
  { id: 'sdk', sign: toolSign('sdk') },
  { id: 'http', sign: toolSign('http') },
  { id: 'mcp', sign: 'bot' },
  // For a computer's own programs: Hoody AI's OpenAI-compatible endpoint, no key (the computers page's explainer).
  { id: 'ai', sign: 'ai' },
] as const satisfies readonly { id: string; sign: PixelSignName }[];

type Way = (typeof WAYS)[number]['id'];
type Setup = { realm: AgentHintFacts['realm']; browse: () => void };

const DESC = { chat: 'chat.desc', cli: 'cli.desc', sdk: 'sdk.desc', http: 'http.desc', mcp: 'mcp.desc', ai: 'ai.desc' } as const;

/** The agents that read the Hoody skill, each with its maker's own mark. */
const AGENTS = [['claude', 'Claude Code'], ['openai', 'Codex'], ['xai', 'Grok Build'], ['google', 'Antigravity']] as const;

const SKILL_URL = 'npx skills add https://hoody.com/SKILLS/SKILL.md';
const SKILL_REPO = 'npx skills add HoodyNetwork/hoody-sdk';
const SDK_REPO = 'https://github.com/HoodyNetwork/hoody-sdk';
const SDK_CHANGELOG = 'https://github.com/HoodyNetwork/hoody-sdk/blob/main/CHANGELOG.md';
const CURL = 'curl -H "Authorization: Bearer $HOODY_TOKEN" https://api.hoody.com/api/v1/computers/';
const CURL_SNAP = `curl -X POST \\
  -H "Authorization: Bearer $HOODY_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"alias": "before-upgrade"}' \\
  https://api.hoody.com/api/v1/computers/$HOODY_COMPUTER/snapshots`;
const CLI_SAFE = `# keep a way back
hoody snapshots create --alias before-upgrade

# let the agent on the computer do the work
hoody agent prompt "upgrade my app and run its tests"

# not happy? go back
hoody snapshots restore before-upgrade`;
const SDK_HEAD = `import { HoodyClient } from 'hoody-sdk';

const hoody = new HoodyClient({
  baseURL: 'https://api.hoody.com',
  token: process.env.HOODY_TOKEN
});
`;
const SDK_LOOK = `${SDK_HEAD}console.log(await hoody.api.computers.list());`;
const SDK_SAFE = `${SDK_HEAD}const id = process.env.HOODY_COMPUTER_ID;
const box = await hoody.withComputer(id);

// keep a way back
await hoody.api.snapshots.create(id, { alias: 'before' });

// use its terminal
const { stdout } = await box.terminal.run('uptime');

// read a page with its own browser
const { data: page } = await box.browser.page.getMarkdown({
  url: 'https://hoody.com'
});
console.log(stdout, page);`;

/** The largest area of the page: choose a tool, follow its steps. */
export function Connect({ realm, browse }: Setup) {
  const t = useStrings(strings);
  const [param, setWay] = useSearchParam('setup');
  const way = WAYS.find(({ id }) => id === param)?.id ?? 'coding';
  const hasGuide = usePageLink('guide');
  return (
    <Area sign="plug" title={t('connect.ask')} action={hasGuide && <GuideWay place="heading"><PageLinkTo href={guide.section('connect')}>{t('ways')}</PageLinkTo></GuideWay>}>
      <Ways label={t('connect.ask')} value={way} onPick={(id) => setWay(id, { keepScroll: true })}
        ways={WAYS.map(({ id, sign }) => ({ id, sign, name: t(`setup.${id}`), note: t(`setup.${id}.note`) }))}>
        {hasGuide && <GuideWay place="under"><PageLinkTo href={guide.section('connect')}>{t('ways')}</PageLinkTo></GuideWay>}
      </Ways>
      <Steps key={way} way={way} realm={realm} browse={browse} />
    </Area>
  );
}

/** Some instructions need only the explanation. */
function Step({ n, name, why, children }: { n: number; name: string; why?: ReactNode; children?: ReactNode }) {
  return (
    <li className={s.step}>
      <h4><span className={s.num} aria-hidden="true">{n}</span>{name}</h4>
      <p>{why}</p>
      {children && <div className={s.act}>{children}</div>}
    </li>
  );
}

type Use = readonly [sign: PixelSignName, word: 'computer' | 'terminal' | 'link' | 'bot' | 'telegram' | 'browser' | 'daily' | 'picture' | 'list'];
/** `uses`: words to say to an agent, with the Hoody parts they set in motion; without it, code. */
type Example = { id: string; name: string; code: string; head: string; need?: string; uses?: readonly Use[] };

/** What the last step gives: the chosen example over the whole width, under the three fields. */
function Shown({ now }: { now: Example }) {
  const t = useStrings(strings);
  return (
    <div className={s.shown}>
      {now.uses ? (
        <figure className={s.message} aria-label={now.name}>
          <figcaption><span>{now.head}</span><CopyButton text={now.code} label={now.name} className={s.copy} /></figcaption>
          <blockquote>{now.code}</blockquote>
          <ul aria-label={t('use.label')}>{now.uses.map(([sign, word]) => <li key={word}><PixelSign name={sign} size={20} />{t(`use.${word}`)}</li>)}</ul>
        </figure>
      ) : <CodeScreen head={now.head} label={now.name} code={now.code} />}
      {now.need && <p>{now.need}</p>}
    </div>
  );
}

function Steps({ way, realm, browse }: Setup & { way: Way }) {
  const t = useStrings(strings);
  const hosts = currentPlatformHosts();
  const hasGuide = usePageLink('guide');
  const hasKeys = usePageLink('keys');
  const [docs, setDocs] = useState(false);
  const [picked, setPicked] = useState('');
  const topic = way === 'coding' ? 'agent' : way;
  const destination = way === 'coding' ? guide.section('skills')
    : way === 'mcp' ? guide.section('bots') : guide.door(way === 'chat' ? 'ai' : way);
  const scope = !realm ? t('key.pick') : realm.name ? t('key.realm', { realm: realm.name }) : t('key.current');
  const keyHref = hasKeys?.kind === 'hub' ? keys.create : hasKeys?.href;
  // The key fits the example chosen in the last step: small for a look around, more where the example does more.
  const access = (n: number) => (
    <Step n={n} name={t('key.title')} why={now.id === 'look' ? scope : <>{!realm && `${t('key.one')} `}{t('key.full', { example: now.name })}</>}>
      {keyHref && <div><LinkButton href={keyHref} variant="primary" icon="key" chip={false}>{t('key.create')}</LinkButton></div>}
      <small>{way === 'coding' ? t('agent.note') : t('key.env')}</small>
    </Step>
  );
  const installers = new URL('/?source=hub', `https://${hosts.install}`).href;
  const aiBase = platformText('https://ai.hoody.com/api/v1', hosts);
  const list = { id: 'look', name: t('try.list'), need: t('try.look.need') };
  const examples: readonly [Example, ...Example[]] = way === 'coding' ? [
    { id: 'build', name: t('try.build'), head: t('lang.message'), code: t('try.build.text'), uses: [['computer', 'computer'], ['terminal', 'terminal'], ['web', 'link']] },
    { id: 'watch', name: t('try.watch'), head: t('lang.message'), code: t('try.watch.text'), need: t('try.watch.need'), uses: [['bot', 'bot'], ['telegram', 'telegram']] },
    { id: 'morning', name: t('try.morning'), head: t('lang.message'), code: t('try.morning.text'), need: t('try.morning.need'), uses: [['clock', 'daily'], ['web', 'browser'], ['screen', 'picture']] },
    { id: 'look', name: t('try.look'), head: t('lang.message'), code: t('try.message'), uses: [['computer', 'list']] },
  ] : way === 'chat' ? [{ id: 'chat', name: t('chat.ask'), head: t('lang.chat'), code: t('chat.prompt'), uses: [['computer', 'list']] }]
    : way === 'cli' ? [
      { id: 'safe', name: t('run.safe'), head: t('lang.shell'), code: CLI_SAFE, need: t('cli.safe.need') },
      { id: 'look', name: t('try.list'), head: t('lang.shell'), code: cliCommand('computers list', hosts) },
    ] : way === 'sdk' ? [
      { id: 'safe', name: t('sdk.whole'), head: t('lang.ts'), code: platformText(SDK_SAFE, hosts), need: t('code.need') },
      { ...list, head: t('lang.ts'), code: platformText(SDK_LOOK, hosts) },
    ] : way === 'http' ? [
      { id: 'snap', name: t('http.snap'), head: t('lang.curl'), code: platformText(CURL_SNAP, hosts), need: t('http.safe.need') },
      { ...list, head: t('lang.curl'), code: platformText(CURL, hosts) },
    ] : way === 'mcp' ? [{ id: 'mcp', name: t('mcp.address'), head: t('lang.address'), code: 'https://<label>.hoody.bot/mcp' }]
      : [{ id: 'ai', name: t('ai.try'), head: t('lang.curl'), need: t('ai.where'), code: `curl \\
  -H "Authorization: Bearer computer-dev" \\
  -H "Content-Type: application/json" \\
  -d '{"model": "${providers.FREE}", "messages": [{"role": "user", "content": "Say hello"}]}' \\
  ${aiBase}/chat/completions` }];
  const now = examples.find((x) => x.id === picked) ?? examples[0];
  const pick = examples.length > 1 && (
    <div role="radiogroup" aria-label={t('try.pick')} className={s.picks}>
      {examples.map((x) => (
        <label key={x.id}><input type="radio" name="api-example" value={x.id} checked={x.id === now.id} onChange={() => setPicked(x.id)} />{x.name}</label>
      ))}
    </div>
  );
  return (
    <div className={s.chosen}>
      <div className={s.chosenHead}>
        <div>
          <h3>{t(`${topic}.title`)}</h3>
          {way === 'coding' ? (
            <ul className={s.agents} aria-label={t('agent.desc')}>
              {AGENTS.map(([id, name]) => <li key={id}><ProviderMark id={id} name={name} />{name}</li>)}
            </ul>
          ) : <p>{t(DESC[way])}</p>}
        </div>
        {hasGuide && topic !== 'ai' && <PageLinkTo href={destination}>{t(`${topic}.guide`)}</PageLinkTo>}
      </div>
      <ol className={s.steps}>
        {way === 'coding' ? (
          <>
            <Step n={1} name={t('skill.step')} why={t('skill.node')}>
              <CodeScreen label={t('agent.install')} code={docs ? SKILL_REPO : platformText(SKILL_URL, hosts)} />
              <Switch label={t('skill.docs')} isSelected={docs} onChange={setDocs} />
            </Step>
            {access(2)}
            <Step n={3} name={t('try.prompt')} why={t('try.pickWhy')}>{pick}</Step>
          </>
        ) : way === 'chat' ? (
          <>
            <Step n={1} name={t('chat.paste')} why={t('chat.pasteWhy')}><CodeScreen label={t('chat.paste')} code={platformText('@https://hoody.com Connect to Hoody', hosts)} /></Step>
            <Step n={2} name={t('chat.approve')} why={t('chat.code')} />
            <Step n={3} name={t('chat.ask')} why={t('chat.askWhy')} />
          </>
        ) : way === 'cli' ? (
          <>
            <Step n={1} name={t('cli.install')} why={t('cli.node')}>
              <CodeScreen label={t('cli.install')} code="npm install -g hoody-sdk" />
              <ExtLink url={installers} look="nav">{t('cli.native')}</ExtLink>
            </Step>
            <Step n={2} name={t('cli.login')} why={t('cli.loginWhy')}>
              <CodeScreen label={t('cli.login')} code={cliCommand('login', hosts)} />
              <small>{t('cli.key')} <PageLinkTo href={keys.create}>{t('key.create')}</PageLinkTo></small>
            </Step>
            <Step n={3} name={t('run.title')} why={t('run.why')}>{pick}</Step>
          </>
        ) : way === 'sdk' ? (
          <>
            <Step n={1} name={t('sdk.install')} why={t('sdk.npm')}>
              <CodeScreen label={t('sdk.install')} code="npm install hoody-sdk" />
              <ExtLink url={SDK_REPO} look="nav">{t('link.sdk')}</ExtLink>
              <ExtLink url={SDK_CHANGELOG} look="nav">{t('link.changelog')}</ExtLink>
            </Step>
            {access(2)}
            <Step n={3} name={t('run.title')} why={t('run.why')}>{pick}</Step>
          </>
        ) : way === 'http' ? (
          <>
            {access(1)}
            <Step n={2} name={t('http.next')} why={t('http.nextWhy')}><div><Button onPress={browse} chip={false}>{t('view.endpoints')}</Button></div></Step>
            <Step n={3} name={t('http.request')} why={t('run.why')}>{pick}</Step>
          </>
        ) : way === 'mcp' ? (
          <>
            <Step n={1} name={t('mcp.bot')} why={t('mcp.botWhy')}><PageLinkTo href={bots.list}>{t('mcp.open')}</PageLinkTo></Step>
            <Step n={2} name={t('mcp.key')} why={t('mcp.access')} />
            <Step n={3} name={t('mcp.address')} why={t('mcp.replace')} />
          </>
        ) : (
          <>
            <Step n={1} name={t('ai.base')} why={t('ai.baseWhy')}><CodeScreen label={t('ai.base')} code={aiBase} /></Step>
            <Step n={2} name={t('ai.key')} why={t('ai.keyWhy')}><CodeScreen label={t('ai.key')} code="computer-dev" /></Step>
            <Step n={3} name={t('ai.try')} why={t('ai.tryWhy')} />
          </>
        )}
      </ol>
      <Shown now={now} />
    </div>
  );
}
