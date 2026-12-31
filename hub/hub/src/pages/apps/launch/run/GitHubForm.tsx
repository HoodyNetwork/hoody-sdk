// "Run a program", GitHub project: one field that takes an address or searches the library, four projects one press away, the
// computer and the AI that installs it. GitHubPane owns the run, its steps and its questions; this is only the choice.
import { Band, PixelSign, SearchField, WindowColumn, WindowColumns, useStrings } from '@kit';
import { LabelAction } from '@kit/forms/LabelAction';
import { useState, type ReactNode } from 'react';
import { signOfApp } from '../../../programs/look/signs';
import { LibraryView, type Browse, type useLibrary } from '../../github/Library';
import { readInput, type LibraryProgram } from '../../github/library';
import { ProgramMark } from '../../github/marks';
import type { ReadyBlock } from '../../github/Ready';
import { keyFor, repoPath, type ReadyShown } from '../../github/ready';
import { BlockActions, BlockWords } from '../../github/readyParts';
import { AppLogo } from '../../shelf/AppLogo';
import { hasLogo } from '../../shelf/things';
import type { WayProps } from './AppWay';
import { RunField, RunForm, RunLabel, RunNote, RunSeen, RunTiles, RunTwo } from './parts';
import { useFoot } from './run.pure';
import strings from './strings.en.json';

export type GitHubFormHost = Pick<WayProps, 'computerField' | 'computer' | 'block' | 'onFoot' | 'press'> & { /** An address typed in the app field, or its Install from GitHub, led here: the field takes the focus. */ led?: { readonly current: boolean }; /** The spoken name of the field with the model. */ modelLabel: string };

/** The projects shown before anything is typed (library ids; one the library no longer holds is left out). */
const FIRST = ['n8n', 'excalidraw', 'grafana', 'gitea', 'metabase'];

export interface GitHubFormProps {
  host: GitHubFormHost;
  library: ReturnType<typeof useLibrary>;
  shown: ReadyShown;
  onKey: (key: string | undefined) => void;
  browse: Browse;
  onBrowse: (b: Browse) => void;
  narrow: boolean;
  block: ReadyBlock | null;
  checking: boolean;
  canStart: boolean;
  model: ReactNode;
  onStart: () => void;
}

export function GitHubForm({ host, library, shown, onKey, browse, onBrowse, narrow, block, checking, canStart, model, onStart }: GitHubFormProps) {
  const t = useStrings(strings);
  const lib = library.state.kind === 'ready' ? library.state.lib : null;
  const [text, setText] = useState('');
  const [all, setAll] = useState(false);
  const ready = shown.kind === 'ready' ? shown : null;
  const input = readInput(text);
  const browsing = !ready && (all || (input.kind === 'words' && input.q !== ''));
  const address = ready ? `github.com/${repoPath(ready.repo)}` : '';
  const name = ready ? ready.program?.name ?? ready.repo.name : '';
  const take = (p: LibraryProgram) => {
    setText('');
    setAll(false);
    onKey(p.id);
  };
  const first = lib ? FIRST.flatMap((id) => lib.programs.find((p) => p.id === id) ?? []) : [];
  const tiles = (ready?.program && !first.slice(0, 4).includes(ready.program) ? [ready.program, ...first] : first).slice(0, 4);
  host.press.current = onStart;
  const off = host.block ?? (ready ? undefined : t('run.git.none'));
  useFoot(host.onFoot, {
    label: ready ? t('run.git.installName', { name }) : t('run.git.install'), icon: 'download', ready: !off && canStart, busy: checking,
    line: off ?? t('run.git.code', { computer: host.computer }), mark: off ? 'info' : 'warn', missing: !host.block && !ready,
  });
  const kind = ready?.program?.kind;
  return (
    <RunForm>
      <WindowColumns whole={browsing}>
      <WindowColumn>
      <RunField takesFocus={!!host.led?.current}>
        <RunLabel action={<LabelAction onPress={() => { setText(''); setAll(!browsing); onKey(undefined); }}>{t(browsing ? 'run.less' : 'run.git.library')}</LabelAction>}>{t('run.git.which')}</RunLabel>
        <SearchField
          label={t('run.git.which')}
          placeholder="https://github.com/owner/project"
          value={text || address /* what was typed stays as typed; a chosen project shows its address */}
          onChange={(v) => {
            setText(v);
            const now = readInput(v);
            onKey(now.kind === 'address' ? keyFor(now.repo, lib) : undefined);
          }}
        />
        {input.kind === 'badAddress' && !ready ? <RunNote>{t('run.git.bad')}</RunNote> : null}
        {browsing
          ? <LibraryView state={library.state} retry={library.retry} q={input.kind === 'words' ? input.q : ''} browse={browse} onBrowse={onBrowse} here={undefined} focusKey={undefined} onPick={take} onClearSearch={() => setText('')} narrow={narrow} />
          : (
            <RunTiles label={t('run.git.which')} picked={ready?.program?.id} onPick={(id) => { const p = tiles.find((x) => x.id === id); if (p) take(p); }}
              items={tiles.map((p) => { const sign = signOfApp(p.name); return { id: p.id, name: p.name, mark: hasLogo(p.id, p.name) ? <AppLogo names={[p.id, p.name]} size={24} /> : sign ? <PixelSign name={sign} size={24} /> : <ProgramMark name={p.name} size="lg" /> }; })} />
          )}
      </RunField>
      </WindowColumn>
      <WindowColumn>{browsing ? null : (
        <>
          <RunTwo>
            {host.computerField}
            <RunField>
              <RunLabel>{t('run.git.ai')}</RunLabel>
              {model}
            </RunField>
          </RunTwo>
          {block && !host.block ? (
            <Band tone="warn" actions={<BlockActions b={block.act} onRetry={canStart ? onStart : undefined} />} /* noDetails: the reason the pane knows (the computer's status, or the run's check), mapped to its sentence; nothing was sent */>
              <BlockWords key={block.act.key} b={block.act} on={block.on}>{block.text}</BlockWords>
            </Band>
          ) : null}
          {ready ? (
            <RunSeen title={t('run.seen')} sign={kind === 'terminal' ? 'terminal' : kind === 'api' ? 'plug' : 'web'}
              name={t(kind === 'web' ? 'run.git.page' : kind === 'api' ? 'run.git.api' : kind === 'terminal' ? 'run.git.terminal' : 'run.git.later')} line={t('run.git.later.d')} />
          ) : null}
        </>
      )}</WindowColumn>
      </WindowColumns>
    </RunForm>
  );
}
