// A small drawing of a program at work, for the pictures of the ready Boards: one app being built, seen in all of them.
// Decoration: commands, code and addresses are the same in every language.
import type { ReactNode } from 'react';
import type { Part } from './arrange';
import { useT } from './text';
import s from './ready.module.css';

const PAGES = ['', '/stats', '/docs', '/login'] as const;

/** The same app on four of its pages: its start, its figures, its guide, its sign-in. */
function page(index: number, words: string): ReactNode {
  switch (index % 4) {
    case 1: return <div className={s.stats}><b /><div><i /><i /><i /><i /><i /><i /><i /></div></div>;
    case 2: return <div className={s.guide}><div><i /><i /><i /><i /></div><div><b /><i /><i /><i /><i /></div></div>;
    case 3: return <div className={s.login}><b /><i /><i /><u /></div>;
    default: return <div className={s.sheet}><strong>{words}</strong><i /><i /><u /></div>;
  }
}

export function Inside({ part, index, name, alone }: { part: Part; index: number; name: string; alone: boolean }) {
  const t = useT();
  const words = name ? t('ready.demo', { computer: name }) : t('ready.demoPlain');
  switch (part) {
    case 'terminal': return <div className={s.shell} dir="ltr">{[
      <><span><em>$</em> bun run dev</span><span className={s.good}>ready on port 3000</span><span><em>$</em> <i /></span></>,
      <><span><em>$</em> bun test</span><span className={s.good}>12 pass, 0 fail</span></>,
      <><span><em>$</em> git status</span><span>nothing to commit</span></>,
    ][alone ? 0 : index % 3]}</div>;
    case 'browser': return (
      <div className={s.web}>
        <div className={s.bar} dir="ltr"><i /><i /><b>{PAGES[index % 4] || ':3000'}</b></div>
        {page(index, words)}
      </div>
    );
    case 'code': return (
      <div className={s.code} dir="ltr">
        <span>&lt;<u>main</u>&gt;</span>
        <span> &lt;<u>h1</u>&gt;</span>
        <span>  {words}</span>
        <span> &lt;/<u>h1</u>&gt;</span>
        <span> &lt;<u>Start</u> /&gt;</span>
        <span>&lt;/<u>main</u>&gt;</span>
      </div>
    );
    default: return (
      <div className={s.talk}>
        <b>{t(part === 'bot' ? 'ready.askBot' : 'ready.askAgent')}</b>
        <i /><i />
        {part === 'agent' && <span className={s.did} dir="ltr"><em /> app.tsx <u>+12</u></span>}
        <i /><i />
      </div>
    );
  }
}
