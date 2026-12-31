// "Connect" and the GitHub mark: for people who use the Hub to link their own tools to Hoody. The window's body is the Guide's own
// (pages/guide/quick/Quick.tsx), loaded as it opens; "All ways to connect" leads to its part "Connect". `?win=connect` opens it. A load
// without the Guide keeps the GitHub mark alone.
import { useState, type ReactElement, type ReactNode, type RefObject } from 'react';
import { Button, Link } from 'react-aria-components';
import { PixelSign, Skeleton } from '@kit';
import { HOODY_32_MARK_PATH } from '@kit/data/BrandMark';
import { Icon } from '@kit/icons';
import { lazyPanel } from '@kit/lazyPanel';
import { ToolSign } from '@kit/look/ToolSign';
import type { ToolKey } from '@kit/look/toolSigns';
import { useSearchParam } from '@kit/nav';
import { Tooltip } from '@kit/overlays/Popover';
import { useStrings } from '@kit/strings';
import { usePageLink } from '../pageLinks';
import { HUB_REPO } from '../publicLinks';
import shell from '../strings.en.json';
import { BarWindow } from './BarWindow';
import { useOpenFrom } from './now/useOpenFrom';
import strings from './connect.strings.en.json';
import s from './bar.module.css';
import c from './connect.module.css';

type Body = (p: { close: () => void; onTool?: (tool: ToolKey) => void }) => ReactNode;
const load = Object.values(import.meta.glob<{ default: Body }>('../../pages/guide/quick/Quick.tsx'))[0];
const Quick = load && lazyPanel(load, 'default', { fallback: <div className={c.wait}><Skeleton rows={6} /></div> });

/** The window. A phone's bar has no room for its button (`trigger` null), but a link to it opens it there as well. */
export function ConnectWindow({ trigger, anchor }: { trigger: ReactElement | null; anchor?: RefObject<Element | null> }) {
  const t = useStrings(strings);
  const guide = usePageLink('guide');
  const [win] = useSearchParam('win');
  const [open, setOpen] = useOpenFrom(win === 'connect');
  const [tool, setTool] = useState<ToolKey>();
  if (!guide || !Quick) return null;
  return (
    <BarWindow end wide="code" trigger={trigger} anchor={anchor} label={t('title')} sign="connect" isOpen={open} onOpenChange={setOpen}
      head={(close) => (
        <div className={c.head}>
          <Joined tool={tool} />
          <strong className={c.title}>{t('title')}</strong>
          <Link href={`${guide.href}#connect`} onPress={close} className={c.all}>{t('all')}<Icon name="chevron-right" size="sm" /></Link>
        </div>
      )}>
      {(close) => <div className={c.body}><Quick close={close} onTool={setTool} /></div>}
    </BarWindow>
  );
}

/** Hoody on one end of the line (its own H, not the Hub's h: the tools are connected to Hoody), the plug in the middle, and on the
 *  other end the tool that is picked below. */
function Joined({ tool }: { tool: ToolKey | undefined }) {
  return (
    <span className={c.joined} aria-hidden="true">
      <span className={c.hoody}><svg viewBox="0 0 32 32" focusable="false"><path fillRule="evenodd" d={HOODY_32_MARK_PATH} /></svg></span>
      <span className={c.plug}><PixelSign name="connect" size={32} /></span>
      {tool ? <ToolSign tool={tool} size="head" className={c.tool} /> : <span className={c.none} />}
    </span>
  );
}

export function ConnectPart() {
  const t = useStrings(strings);
  const h = useStrings(shell);
  return <>
    <ConnectWindow trigger={
      <Button className={s.tool}>
        <PixelSign name="connect" size={20} />
        <span className={s.connectWord}>{t('connect')}</span>
      </Button>
    } />
    <Tooltip content={h('social.github')} placement="bottom">
      <Link className={`${s.tool} ${c.github}`} data-bar-github="" href={HUB_REPO} target="_blank" rel="noopener noreferrer" aria-label={h('social.github')}><Icon name="github" /></Link>
    </Tooltip>
  </>;
}
