// Ready, the second step of From GitHub, in the terminal. What it shows, its words, its block and its Start are the
// web file's (Ready.tsx; the block's way out and the facts are readyParts.tsx, shared by both); the notes are at its
// top. Here the two parts always stack (the program, then the install box, Start last), as the web does when the pane
// is narrow. Focus on open: Start takes it itself when the pane asks
// for Start, the program's heading is revealed when it asks for the heading. Escape on the Library button or on Start
// is the Library button; anywhere else it is the surrounding drawer's.
import { AnatomySection, Band, Button, ComputerMark, ComputerRequired, Facts, Monogram, Row, Stack, StepList, Tag, focusSection, useStrings } from '@kit';
import { useEffect } from 'react';
import strings from '../strings.en.json';
import type * as Web from './Ready';
import { BlockActions, BlockWords, readyFacts } from './readyParts';

export type { ReadyBlock, ReadyProps } from './Ready';

export { BlockActions } from './readyParts';

/** The two parts' anchors (focusSection finds the heading by them). */
const WHAT = 'gh-ready-what';
const HOW = 'gh-ready-how';

export const Ready: typeof Web.Ready = ({ repo, program, tint, computer, computerColor, canStart, checking, block, noComputer, model, onStart, onBack, focus }) => {
  const t = useStrings(strings);
  // Once, when Ready opens (the pane keys it by what it shows). Start takes the focus through its own autoFocus.
  useEffect(() => {
    if (focus === 'heading') focusSection(WHAT);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- on open only
  }, []);

  const escape = (e: { key: string; preventDefault: () => void }) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    onBack();
  };

  const { shownRepo, facts } = readyFacts(t, repo, program);

  return (
    <Stack gap={3}>
      <Row>
        <Button variant="ghost" icon="arrow-left" onPress={onBack} onKeyDown={escape}>
          {t('gh.toLibrary')}
        </Button>
      </Row>
      <Stack gap={4}>
        <AnatomySection id={WHAT} title={program ? program.name : shownRepo} description={program ? t('gh.ready.tagline', { tagline: program.tagline }) : t('gh.notInLibrary')} note={program ? t('gh.inLibrary') : undefined}>
          <Row gap={2} wrap>
            <Monogram name={program ? program.name : '?'} size="xl" tint={program ? tint : undefined} />
            {program ? <Tag>{t(`gh.lib.kind.${program.kind}`)}</Tag> : null}
            {program && program.port !== null ? <Tag>{t('gh.ready.port', { port: program.port })}</Tag> : null}
            {program ? <Tag>{program.stack}</Tag> : null}
          </Row>
          <Facts items={facts} columns={1} label={t('gh.ready.facts', { name: program ? program.name : shownRepo })} />
        </AnatomySection>
        <AnatomySection id={HOW} title={t('gh.ready.install')}>
          {noComputer ? null : <Facts items={[{ label: t('gh.ready.installOn'), value: <><ComputerMark color={computerColor} /> {computer}</> }]} columns={1} />}
          <StepList label={t('gh.stepsHow')} groups={[{ where: t('gh.stepsHow'), items: [{ text: t('gh.step.clone') }, { text: t('gh.step.install') }, { text: t('gh.step.start') }] }]} />
          {noComputer ? (
            <ComputerRequired inline state="none" body={t('gh.noComputer')} />
          ) : (
            <>
              {block ? (
                <Band tone="warn" actions={<BlockActions b={block.act} onRetry={canStart ? onStart : undefined} />} /* noDetails: the reason the pane knows (the computer's status, or the run's check), mapped to its sentence; nothing was sent */>
                  <BlockWords key={block.act.key} b={block.act} on={block.on}>{block.notSent ? t('gh.blockNotSent', { reason: block.text }) : block.text}</BlockWords>
                </Band>
              ) : (
                /* The one caution before Start: a pasted repository gets the stronger one. */
                <Band tone={program ? 'neutral' : 'warn'} /* noDetails: the Hub's own caution about the repo; nothing was sent */>
                  {program ? t('gh.ready.caution', { repo: shownRepo, computer }) : t('gh.warning', { repo: shownRepo, computer })}
                </Band>
              )}
              {model}
              <Row>
                <Button variant="primary" onPress={onStart} isDisabled={!canStart || !!checking} busy={!!checking} fullWidth autoFocus={focus === 'start'} onKeyDown={escape}>
                  {t('gh.start')}
                </Button>
              </Row>
            </>
          )}
        </AnatomySection>
      </Stack>
    </Stack>
  );
};
