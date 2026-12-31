// ConvHeader: the conversation's header. The title; a meta line that always says where the chat runs (the computer as a chip
// with its state, · realm, then the folder; on a phone the agent is left to Details, and on the narrowest the folder too); the model chip (the chat's model, one
// press to where model and thinking are switched); the capability line (what this chat can do, in the host's words); the status
// pill when it says something; and the buttons: back to the list on a small frame, Details, and the host's own actions.
// Nothing here is guessed: the model chip and the capability line are drawn only from what the host read. The context in use is
// not drawn: no host reports it yet.
// Needs-you is the accent everywhere; paused is warn.
import { useId, type ReactNode } from 'react';
import { providers } from '@core';
import { Button, IconButton } from '../controls/Button';
import { Link, TextButton } from '../controls/Link';
import { StatusPill, Tag, type Tone } from '../data/Display';
import { latinDir } from '../data/latinDir';
import { Icon } from '../icons';
import { useStrings } from '../strings';
import { SpeedBars } from '../widgets/SpeedBars';
import { clean, scrubSecrets } from './code';
import { headName, metaModelName } from './headName';
import { reachSaidByChip, type ConvMeta } from './source';
import { isSmall, type SizeClass } from './useSizeClass';
import strings from './ConvHeader.strings.en.json';
import s from './ConvHeader.module.css';

const TONE: Record<ConvMeta['status'], Tone> = { loading: 'neutral', idle: 'neutral', running: 'ok', needs: 'accent', paused: 'neutral', closed: 'neutral', unreachable: 'danger' };

/** Whether the status pill says something the frame does not: an idle or loading chat draws none (its transcript says it). On a
 *  phone running and needs-you are said by the pinned working and Needs-you bars, so only the states no bar names are drawn. */
const pillShown = (status: ConvMeta['status'], size: SizeClass): boolean =>
  status !== 'idle' && status !== 'loading' && (size !== 'xs' || (status !== 'running' && status !== 'needs'));

/** What this chat can do, said once under where it runs. The words are the host's (it knows the agent and its tools). */
export interface ConvCapability {
  /** The kind of chat in two or three words ("Chat only", "Works on atlas"). */
  tag: string;
  /** One sentence: what it can and cannot do. */
  text: string;
  /** Opens the host's own control where this is changed. */
  onChange?: () => void;
}

/** The chat's model as the host read it. */
export interface ConvModel {
  /** The model as the agent reports it (a picker spec); the header names it by the one rule (headName). */
  spec: string;
  /** The plan's own label of the model, where the host has read it (Google's ids say little to a person). */
  label?: string;
  /** The computer's catalogue, for the model's public name; null = not readable (named by the spec alone). */
  catalogue: providers.Catalogue | null;
}

export interface ConvHeaderProps {
  /** Choose the component size for the available space. */
  size: SizeClass;
  /** Title shown above the content. */
  title: string | null;
  /** Secondary information alongside the title. */
  meta: ConvMeta | undefined;
  /** Whether the details pane is visible. */
  detailsOpen: boolean;
  /** Request a change to the details view. */
  onDetails: () => void;
  /** Below 840 the conversation has a way back to the list. */
  onBack?: () => void;
  /** Whose chat this is, with the way to it (the AI page: the Bot a chat belongs to), at the start of the line that says where
   *  the chat runs. That line stands at its height as soon as this is given, whether it draws something yet or not. */
  owner?: ReactNode;
  /** The host's own buttons (Add to Board, the ⋯ menu). */
  actions?: ReactNode;
  /** The capability line; absent while the host does not know (nothing is guessed). */
  capability?: ConvCapability | null;
  /** The model chip; absent while the host does not know the model. */
  model?: ConvModel | null;
  /** The chip's press: the host's own way to switch the model or how hard it thinks (Details › Session). Without it the chip
   *  is not drawn. */
  onModel?: () => void;
}

/** Keep the conversation identity and controls together. */
export function ConvHeader({ size, title, meta, detailsOpen, onDetails, onBack, owner, actions, capability, model, onModel }: ConvHeaderProps) {
  const t = useStrings(strings);
  const speedId = useId();
  // Keys hidden first, then cleaned and bounded, as Details shows the same fields.
  const text = (x: string, max: number): string => clean(scrubSecrets(x), max).text;
  const modelName = model ? text(headName(model, t('head.model.unnamed')), 80) : '';
  const shown = title && title.trim() ? text(title, 140) : t('head.untitled');
  const folder = meta?.folder ? text(meta.folder, 160) : '';
  const state = meta?.computerState;
  // The realm beside the computer chip, after the same separator the line always had.
  const realm = meta ? text(meta.realm, 80) : '';
  const [realmDir, modelDir] = [latinDir(realm), latinDir(modelName)];
  return (
    <header className={s.head} data-size={size}>
      {isSmall(size) && onBack && <IconButton icon="arrow-left" label={t('head.back')} onPress={onBack} className={s.back} />}
      <div className={s.text}>
        {/* Allow two lines on small screens. The tooltip always has the full title. */}
        <h2 className={s.title} dir={latinDir(shown)} translate="no" title={shown}>{shown}</h2>
        {/* Where it runs, then the model chip at the end of the same row (one header row less than a chip on its own row). */}
        {(meta || owner || (model && onModel)) && (
          <div className={s.where}>
            {owner && <div className={s.owner}>{owner}</div>}
            {meta && (
              <ul className={s.meta} aria-label={t('head.meta')}>
                {/* The computer as a chip (a label: it does nothing on a press), its state as a dot and in words for a screen
                    reader; the realm beside it. Every open chat draws it, on the top bar's computer or another. The spaces
                    between the parts are text only (both boxes are flex rows, which draw none): the line still reads
                    "atlas · Work", and the state is its own word. */}
                <li className={s.place}>
                  <Tag className={s.chip}>
                    <Icon name="computer" size="sm" />
                    <span className={s.chipName} dir={latinDir(meta.computer)} translate="no">{text(meta.computer, 80)}</span>
                    {state && <span className={s.dot} data-state={state} aria-hidden="true" />}
                    {state && ' '}
                    {state && <span className={s.srOnly}>{t(`head.computerState.${state}` as 'head.computerState.running')}</span>}
                  </Tag>
                  {' '}
                  <span className={s.realm} translate="no">{realmDir ? <>{'· '}<span className={s.realmName} dir={realmDir}>{realm}</span></> : `· ${realm}`}</span>
                </li>
                {folder && <li className={s.folder} translate="no"><Icon name="files" size="sm" /><bdi dir="ltr">{folder}</bdi></li>}
                {meta.agent && <li className={s.opt} translate="no">{meta.agentHref ? <Link href={meta.agentHref}>{text(meta.agent, 80)}</Link> : text(meta.agent, 80)}</li>}
                {meta.model && !(model && onModel) && <li className={s.opt} translate="no">{text(metaModelName(meta.model, t('head.model.unnamed')), 80)}</li>}
              </ul>
            )}
            {model && onModel && (
              <Button variant="ghost" size="xs" icon="hoody-ai" iconEnd="chevron-down" literal shrink className={s.model} onPress={onModel} aria-label={t('head.model', { name: modelName })} aria-describedby={model.spec === providers.FREE ? speedId : undefined}>
                {modelDir ? <span className={s.modelName} dir={modelDir}>{modelName}</span> : modelName}
                <SpeedBars spec={model.spec} within wordsId={speedId} />
              </Button>
            )}
          </div>
        )}
        {capability && (
          <p className={s.cap} data-capability>
            <Tag>{capability.tag}</Tag>
            <span className={s.capText}>{capability.text}</span>
            {capability.onChange && <TextButton onPress={capability.onChange}>{t('head.change')}</TextButton>}
          </p>
        )}
      </div>
      <div className={s.actions}>
        {meta && pillShown(meta.status, size) && !reachSaidByChip(meta) && <StatusPill tone={TONE[meta.status]} dot={meta.status === 'running' || meta.status === 'needs'}>{t(`head.status.${meta.status}` as 'head.status.idle')}</StatusPill>}
        {actions}
        <IconButton data-details-toggle size="sm" icon="panel-right" label={detailsOpen ? t('head.detailsClose') : t('head.details')} pressed={detailsOpen} onPress={onDetails} />
      </div>
    </header>
  );
}
