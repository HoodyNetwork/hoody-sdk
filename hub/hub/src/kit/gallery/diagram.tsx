// The Diagram in the gallery (/_kit?tab=pieces, under the links between things): one box and three that hang on it, one for each
// thing a box can say: it waits, it works, its last run failed. Sample values only; nothing is read and no press does anything.
import { Diagram } from '../diagram/Diagram';
import { DiagramBox } from '../diagram/DiagramBox';
import { Icon } from '../icons';

/** The sample words. They stand in for the names and messages of somebody's own work, so no language has them. */
const WORDS = {
  whole: 'atlas and its jobs',
  root: 'atlas',
  open: 'Open',
  works: 'Working',
  waits: 'Needs you',
  failed: 'Failed',
  answer: 'Answer',
  last: 'Last message',
  none: 'Nothing yet',
  said: 'Two jobs run, one waits for you.',
  deploy: 'Deploy the staging site',
  command: './deploy.sh staging',
  tests: 'Run the tests',
  doing: 'Step 2 of 4',
  backup: 'Back up the database',
  broke: 'The disk is full.',
};
const nothing = (): void => undefined;
const sign = <Icon name="programs" />;

export function DiagramSpecimen() {
  return (
    <Diagram
      label={WORDS.whole}
      root={{ id: 'root', group: 'works', box: <DiagramBox root group="works" sign={sign} name={WORDS.root} openLabel={WORDS.open} onOpen={nothing} state={WORDS.works} message={{ sign, label: WORDS.last, words: WORDS.said, none: WORDS.none }} /> }}
      items={[
        { id: 'deploy', group: 'needs', box: <DiagramBox group="needs" sign={sign} name={WORDS.deploy} openLabel={WORDS.open} onOpen={nothing} state={WORDS.waits} wants={WORDS.command} ask={{ label: WORDS.answer, onPress: nothing }} /> },
        { id: 'tests', group: 'works', box: <DiagramBox group="works" sign={sign} name={WORDS.tests} openLabel={WORDS.open} onOpen={nothing} state={WORDS.works} doing={WORDS.doing} steps={{ at: 2, of: 4, label: WORDS.doing }} /> },
        { id: 'backup', group: 'done', box: <DiagramBox group="failed" sign={sign} name={WORDS.backup} openLabel={WORDS.open} onOpen={nothing} state={WORDS.failed} message={{ sign, label: WORDS.last, words: WORDS.broke, none: WORDS.none }} /> },
      ]}
      empty={{ title: WORDS.none, body: WORDS.said, action: { label: WORDS.open, onPress: nothing } }}
    />
  );
}
