// The parts of the windows that start something on a computer, in the terminal: same words, same order as parts.tsx.
import { Box, Text } from '@term/prim';
import { Button } from '../controls/Button';
import { SegmentedControl } from '../controls/SegmentedControl';
import { TextField } from '../forms/fields';
import type * as Web from './parts';

export type { CommandLineProps, StartCard } from './parts';

export const StartForm: typeof Web.StartForm = ({ children }) => <Box dir="column" gap={1} shrink={0}>{children}</Box>;

export const StartField: typeof Web.StartField = ({ children }) => <Box dir="column" shrink={0}>{children}</Box>;

export const StartLines: typeof Web.StartLines = ({ children }) => <Box dir="column" gap={1} shrink={0}>{children}</Box>;

export const StartLine: typeof Web.StartLine = ({ children, end }) => (
  <Box dir="column" shrink={0}>
    {children}
    {end}
  </Box>
);

export const StartTwo: typeof Web.StartTwo = ({ children }) => <Box dir="column" gap={1} shrink={0}>{children}</Box>;

export const StartLabel: typeof Web.StartLabel = ({ children, help, action }) => (
  <Box dir="row" gap={2} shrink={0}>
    <Text bold>{children}</Text>
    {help ?? null}
    {action ?? null}
  </Box>
);

export const StartCards: typeof Web.StartCards = <V extends string>({ label, cards, value, onChange, isDisabled = false }: Parameters<typeof Web.StartCards<V>>[0]) => {
  const line = cards.find((c) => c.id === value)?.line;
  return (
    <Box dir="column" shrink={0}>
      {/* '' names no card: without a value the control would show the first one as chosen, and a press on it would do nothing. */}
      <SegmentedControl<V> label={label} value={value ?? ('' as V)} onChange={onChange} isDisabled={isDisabled} items={cards.map((c) => ({ id: c.id, label: c.name }))} />
      {line ? <Text colour="muted">{line}</Text> : null}
    </Box>
  );
};

export const CommandLine: typeof Web.CommandLine = ({ label, value, onChange, placeholder, errorMessage, isDisabled, inputRef, onKeyDown, end }) => (
  <Box dir="column" shrink={0}>
    <TextField label={label} mono value={value} onChange={onChange} placeholder={placeholder} errorMessage={errorMessage} isDisabled={isDisabled} inputRef={inputRef} onKeyDown={onKeyDown} />
    {end ?? null}
  </Box>
);

export const StartFold: typeof Web.StartFold = ({ title, answer, isOpen, onOpenChange, children }) => (
  <Box dir="column" shrink={0}>
    <Button literal variant="ghost" aria-expanded={isOpen} onPress={() => onOpenChange(!isOpen)}>{answer ? `${title}: ${answer}` : title}</Button>
    {isOpen ? children : null}
  </Box>
);

export const StartFolds: typeof Web.StartFolds = ({ children }) => <Box dir="column" shrink={0}>{children}</Box>;
