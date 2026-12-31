// A drawing of an app's start page, in that app's own colours: what an answer to a Bot changes is seen on it at once. It is a picture,
// no control: nothing in it can be pressed, and a screen reader hears `label` instead. The app is made up; its name and what stands
// in its small terminal are not translated.
import s from './StartPage.module.css';

const APP = 'Shiplog';
const RUN = ['$ shiplog draft', '14 commits since v2.3', '3 features, 2 fixes', 'Draft ready: v2.4'] as const;
const PLANS = ['$0', '$12', '$40'] as const;

export interface StartPageProps {
  /** What stands first on it; null: the page as it was. */
  lead: 'what' | 'demo' | 'price' | null;
  /** Its colours; null: the ones it had. */
  look: 'calm' | 'dark' | 'bold' | null;
  /** What a screen reader hears of it. */
  label: string;
  /** The words of its headline for what stands first. */
  headline: string;
  text: string;
  /** Its button. */
  button: string;
  /** Three things the app does. */
  facts: readonly string[];
  /** The names of its three plans. */
  plans: readonly string[];
}

export function StartPage({ lead, look, label, headline, text, button, facts, plans }: StartPageProps) {
  return (
    <div className={s.window} role="img" aria-label={label} data-start-page={lead ?? ''} data-look={look ?? ''}>
      <div className={s.bar}><i /><i /><i /></div>
      <div className={s.top}>
        <span className={s.app} translate="no"><i />{APP}</span>
        <span className={s.links}><i /><i /><i /></span>
      </div>
      <div className={s.hero}>
        <div className={s.words}>
          <b className={s.headline}>{headline}</b>
          <span className={s.text}>{text}</span>
          <span className={s.press}>{button}</span>
        </div>
        {/* Drawn anew for each answer, so it comes in as something new. */}
        <div key={lead ?? ''} className={s.shown}>
          {lead === null && <div className={s.paper}><i /><i /><i /><i /></div>}
          {lead === 'what' && (
            <div className={s.facts}>{facts.map((f, i) => <span key={f} className={s.fact}><i>{i + 1}</i>{f}</span>)}</div>
          )}
          {lead === 'demo' && (
            <div className={s.run} translate="no" dir="ltr">{RUN.map((l) => <span key={l}>{l}</span>)}</div>
          )}
          {lead === 'price' && (
            <div className={s.plans}>{plans.map((p, i) => <span key={p} className={s.plan}><span>{p}</span><b translate="no">{PLANS[i]}</b><i /><i /></span>)}</div>
          )}
        </div>
      </div>
    </div>
  );
}
