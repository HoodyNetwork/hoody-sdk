// ModelControl: whose AI answers and which model, in the message box, with what is left of its limit as a ring that empties. The thinking
// level always stands beside it (MessageBox `think`), never behind it. It changes the model in one of two ways, the page's choice:
//   - `pick`: the Hub's one model dropdown (kit/pick ModelPick) opens right here. For a page that has the models read.
//   - `onOpen`: the page's own window for this chat (it asks before a change that ends a conversation).
// It reads nothing and changes nothing by itself.
import { rateLimitBlocked, rateLimitPercent, type RateLimitReading } from '../agent/rateLimit';
import { rateLimitText } from '../agent/RateLimitChip';
import limitStrings from '../agent/RateLimitChip.strings.en.json';
import { useLimitView } from '../agent/slim/SlimLimit';
import { Button } from '../controls/Button';
import type { IconName } from '../icons';
import { ModelPick, type ModelPickProps } from '../pick';
import { useStrings } from '../strings';
import type { ChatModel, ChatProvider } from './shape';
import strings from './chat.strings.en.json';
import s from './chat.module.css';

const MARK: Readonly<Record<ChatProvider, IconName>> = { claude: 'claude', openai: 'openai', google: 'google', hoody: 'free-model', other: 'ai' };

export interface ModelControlProps {
  model: ChatModel;
  /** Percent left of the limit that counts now; absent: not read, and nothing is shown. */
  left?: number;
  /** When that limit starts again ("18:00"); said in words once nothing is left. */
  resets?: string;
  /** Why it cannot be changed now: the control stays readable. */
  why?: string;
  busy?: boolean;
  /** Little room (MessageBox sets it): the provider's mark says whose model it is, so the name leaves that word out. The whole name stays the button's name. */
  short?: boolean;
  onOpen?: () => void;
  pick?: Omit<ModelPickProps, 'label' | 'size' | 'isDisabled' | 'className'>;
}

/** What is left of the limit; the number is its tooltip and stands in the button's name. */
function Ring({ left, title, named = false }: { left: number; title: string; /** It stands beside a control that does not say it. */ named?: boolean }) {
  return (
    <span className={s.ring} data-low={left <= 10 ? '' : undefined} title={title} {...(named ? { role: 'img', 'aria-label': title } : {})}>
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="6" />
        {left > 0 && <circle cx="8" cy="8" r="6" pathLength={100} strokeDasharray={`${left} 100`} transform="rotate(-90 8 8)" />}
      </svg>
    </span>
  );
}

/** The plan's limit as the agent reported it, as the ring beside the model: how much is left; its window and when it starts again are its
 *  tooltip. Nothing without a figure, and nothing once it is used up: that is said over the box. */
export function LimitRing({ reading }: { reading: RateLimitReading | null }) {
  const t = useStrings(limitStrings);
  const v = useLimitView(reading);
  if (!v || !v.governing.hasUtilization || rateLimitBlocked(v)) return null;
  return <Ring named left={Math.max(0, 100 - rateLimitPercent(v.governing))} title={rateLimitText(t, v, Date.now())} />;
}

export function ModelControl({ model, left, resets = '', why, busy = false, short = false, onOpen, pick }: ModelControlProps) {
  const t = useStrings(strings);
  const name = model.label || t('chat.model.unread');
  const pct = left === undefined ? null : Math.max(0, Math.min(100, Math.round(left)));
  const limit = pct === null ? null : (
    <>
      <Ring left={pct} title={pct === 0 && resets ? t('chat.model.resets', { at: resets }) : t('chat.model.left', { pct: String(pct) })} />
      {pct === 0 && resets && !short && <span className={s.resets}>{t('chat.model.resets', { at: resets })}</span>}
    </>
  );
  if (pick && !why) {
    return <span className={s.model}><ModelPick {...pick} label={t('chat.model.label')} size="toolbar" isDisabled={busy} className={s.modelField} />{limit}</span>;
  }
  const said = pct === null ? t('chat.model.name', { name }) : t('chat.model.nameLeft', { name, pct: String(pct) });
  return (
    <span className={s.model}>
      <Button
        variant="ghost" size="sm" icon={MARK[model.provider]} literal shrink busy={busy} isDisabled={!!why || !onOpen}
        {...(why ? { disabledReason: why } : {})} aria-label={said} onPress={onOpen} className={s.modelButton}
      >
        <span className={s.modelName}>{short && model.provider === 'claude' ? name.replace(/^Claude\s+/u, '') : name}</span>
      </Button>
      {limit}
    </span>
  );
}
