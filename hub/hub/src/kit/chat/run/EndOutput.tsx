// What a program wrote, its end first: how it went stands there. A long one shows its last lines, and all of it on a press; Copy always
// takes all of it. Made of kit parts alone, so a terminal draws it as well.
import { useMemo, useState } from 'react';
import { TextButton } from '../../controls/Link';
import { CodeBlock } from '../../data/Ids';
import { Stack } from '../../layouts/Stack';
import { useStrings } from '../../strings';
import { foldText, linesIn, OUT_CHARS, OUT_LINES } from './run.pure';
import strings from './run.strings.en.json';

export interface EndOutputProps {
  /** What it wrote, as CodeBlock takes it. */
  code: string;
  /** What it is, for a reader who does not see it. */
  label: string;
}

export function EndOutput({ code: text, label }: EndOutputProps) {
  const t = useStrings(strings);
  const [all, setAll] = useState(false);
  const end = useMemo(() => foldText(text, OUT_LINES, OUT_CHARS, true), [text]);
  const lines = linesIn(text).length;
  return (
    <Stack gap={2}>
      {end.folded && (
        <TextButton aria-expanded={all} onPress={() => setAll(!all)}>
          {all ? t('run.less') : lines > OUT_LINES ? t('run.allLines', { n: lines }) : t('run.allText')}
        </TextButton>
      )}
      <CodeBlock code={all ? text : end.text} fullText={text} label={label} wrap lang="ansi" />
    </Stack>
  );
}
