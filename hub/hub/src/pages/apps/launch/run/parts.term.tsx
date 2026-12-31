// The drawn parts of "Run a program" in the terminal: the four ways as one row of choices, the tiles and what was found as
// buttons, a part's name in bold. Same words, same order as parts.tsx.
import { Button, SegmentedControl } from '@kit';
import { Box, Text } from '@term/prim';
import type * as Web from './parts';
import { RUN_WAYS } from './run.pure';

export const WayCards: typeof Web.WayCards = ({ label, words, value, onChange, isDisabled = false }) => (
  <Box dir="column" shrink={0}>
    <SegmentedControl label={label} value={value} onChange={onChange} isDisabled={isDisabled} items={RUN_WAYS.map((w) => ({ id: w, label: words[w].name }))} />
    <Text colour="muted">{words[value].line}</Text>
  </Box>
);

export const RunTiles: typeof Web.RunTiles = ({ items, picked, onPick, isDisabled = false }) => (
  items.length === 0 ? null : (
    <Box dir="row" gap={1} shrink={0} wrap>
      {items.map((x) => <Button key={x.id} literal size="sm" variant={x.id === picked ? 'secondary' : 'ghost'} isDisabled={isDisabled} onPress={() => onPick(x.id)}>{x.name}</Button>)}
    </Box>
  )
);

export const RunRows: typeof Web.RunRows = ({ items, onPick }) => (
  <Box dir="column" shrink={0}>
    {items.map((x) => (
      <Box key={x.id} dir="row" gap={1} shrink={0}>
        <Button literal size="sm" variant="ghost" onPress={() => onPick(x.id)}>{x.name}</Button>
        {x.line ? <Text colour="muted">{x.line}</Text> : null}
      </Box>
    ))}
  </Box>
);

export const RunNote: typeof Web.RunNote = ({ children }) => <Text colour="muted">{children}</Text>;

export const RunForm: typeof Web.RunForm = ({ children }) => <Box dir="column" gap={1} shrink={0}>{children}</Box>;

export const RunField: typeof Web.RunField = ({ children }) => <Box dir="column" shrink={0}>{children}</Box>;

export const RunTwo: typeof Web.RunTwo = ({ children }) => <Box dir="column" gap={1} shrink={0}>{children}</Box>;

export const RunModel: typeof Web.RunModel = ({ name, onPress, level }) => (
  <Box dir="row" gap={2} shrink={0}>
    <Button literal size="sm" onPress={onPress}>{name}</Button>
    {level ?? null}
  </Box>
);

export const RunLabel: typeof Web.RunLabel = ({ children, action }) => (
  <Box dir="row" gap={2} shrink={0}>
    <Text bold>{children}</Text>
    {action ?? null}
  </Box>
);

export const RunSeen: typeof Web.RunSeen = ({ title, name, line }) => (
  <Box dir="column" shrink={0}>
    <Text bold>{title}</Text>
    <Text>{name}</Text>
    <Text colour="muted">{line}</Text>
  </Box>
);

export const RUN_PARTS: typeof Web.RUN_PARTS = { RunForm, RunField, RunTwo, RunLabel, RunNote, RunTiles, RunSeen };
export type RunParts = typeof RUN_PARTS;
