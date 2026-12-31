// Where something is made or saved, in the terminal: the computer, its drive, the full path on one line that wraps.
import { Box, Text } from '../../term/prim';
import { ComputerLetter } from '../data/ComputerRow';
import { TextField } from '../forms/fields';
import { Band } from '../states/Band';
import { useStrings } from '../strings';
import type * as Web from './PlaceLine';
import { shownPath } from './placeLine.pure';
import strings from './placeLine.strings.en.json';

export type { PathNameFieldProps, PathResultProps, PathTextProps, PlaceFieldsProps, PlaceLineProps } from './PlaceLine';

/** Terminal PathText — the whole path; the terminal wraps it. */
export const PathText: typeof Web.PathText = ({ path }) => <Text>{shownPath(path)}</Text>;

/** Terminal PlaceLine — the computer, a drive's name, the path. */
export const PlaceLine: typeof Web.PlaceLine = ({ computer, path, place, label }) => {
  const t = useStrings(strings);
  const name = label ?? t(path === undefined ? 'computer' : 'where');
  return (
    <Box dir="row" wrap gapX={1} sem={{ role: 'group', name }}>
      <Text colour="muted">{name}</Text>
      <Box dir="row" gap={1}><ComputerLetter name={computer.name} color={computer.color} /><Text bold>{computer.name}</Text></Box>
      {place ? <Text>{place.name}</Text> : null}
      {path === undefined ? null : <PathText path={path} />}
    </Box>
  );
};

/** Terminal PlaceFields — the label, the fields under each other, why not or the whole path. */
export const PlaceFields: typeof Web.PlaceFields = ({ label, children, off, result }) => {
  const t = useStrings(strings);
  const name = label ?? t('where');
  return (
    <Box dir="column" sem={{ role: 'group', name }}>
      <Text colour="muted">{name}</Text>
      {children}
      {off ? <Band tone="warn" size="table" /* noDetails: said before anything is sent */>{off}</Band>
        : result ? <PathResult folder={result.folder} name={result.name} /> : null}
    </Box>
  );
};

/** Terminal PathNameField — the field of the new name, the path under it. */
export const PathNameField: typeof Web.PathNameField = ({ label, value, onChange, folder, shown, hint, isDisabled = false, errorMessage, placeholder }) => (
  <TextField
    label={label} value={value} onChange={onChange} isDisabled={isDisabled} errorMessage={errorMessage} mono
    {...(placeholder ? { placeholder } : {})}
    description={<PathResult folder={folder} name={shown} {...(hint ? { hint } : {})} />}
  />
);

/** Terminal PathResult — the path as it is typed, in a field's own quiet ink. */
export const PathResult: typeof Web.PathResult = ({ folder, name, hint }) => {
  const t = useStrings(strings);
  return (
    <Box dir="column">
      <Text colour="muted">{shownPath(`${t('full')} ${folder === '/' ? '' : folder}/${name || '…'}`)}</Text>
      {hint ? <Text colour="muted">{hint}</Text> : null}
    </Box>
  );
};
