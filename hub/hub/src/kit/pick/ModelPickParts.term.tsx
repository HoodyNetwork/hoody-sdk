// ModelPick's own parts in the terminal. A row there is one line without a side, so the chosen model's level, "always the newest" and the
// star stand in the foot, with the way to all models: everything the web's window offers, by keys.
import { Box, Text } from '../../term/prim';
import { Button } from '../controls/Button';
import type * as Web from './ModelPickParts';

export type { MakerButton, ModelFiltersProps, ModelFootProps, PartChoice, PartChoices, RowChoicesProps } from './ModelPickParts';

/** Terminal Makers — show one provider's models, or go to its sign-in. */
export const Makers: typeof Web.Makers = ({ makers, said }) => (
  <Box dir="column">
    <Box dir="row" wrap gapX={1}>
      {makers.map((m) => <Button key={m.id} size="sm" variant="ghost" pressed={m.on} onPress={m.onPress}>{m.says ? `${m.name} (${m.says})` : m.name}</Button>)}
    </Box>
    {said ? <Text colour="muted">{said}</Text> : null}
  </Box>
);

const Group = ({ of }: { of: Web.PartChoices }) => (
  <Box dir="column">
    <Box dir="row" wrap gapX={1}>
      <Text colour="muted">{of.label}</Text>
      {of.options.map((o) => <Button key={o.key} size="sm" variant="ghost" pressed={o.on} onPress={o.onPress}>{o.label}</Button>)}
    </Box>
    {of.line ? <Text colour="muted">{of.line}</Text> : null}
  </Box>
);

/** So many choices of one kind stand over the list: two hundred providers would push it out of sight. The search finds a provider's models
 *  by its name. */
const AT_MOST = 12;
const fewer = (g: Web.PartChoices): Web.PartChoices => ({ ...g, options: g.options.filter((o, i) => i < AT_MOST || o.on) });

/** Terminal ModelFilters — narrow the full list to what a model can do, its price, its provider. */
export const ModelFilters: typeof Web.ModelFilters = ({ label, count, isOpen, onOpen, groups, said, clear }) => (
  <Box dir="column">
    <Box dir="row" wrap gapX={1}>
      <Button size="sm" variant="ghost" pressed={isOpen} onPress={() => onOpen(!isOpen)}>{count ? `${label} (${count})` : label}</Button>
      {count ? <Button size="sm" variant="ghost" onPress={clear.onPress}>{clear.label}</Button> : null}
      {said ? <Text colour="muted">{said}</Text> : null}
    </Box>
    {isOpen ? groups.map((g) => <Group key={g.label} of={fewer(g)} />) : null}
  </Box>
);

/** Terminal ModelFilterChoices — nothing: the terminal draws the choices with the line, over the list. */
export const ModelFilterChoices: typeof Web.ModelFilterChoices = () => <></>;

/** Terminal RowChoices — set the model's thinking level, keep to its version, mark it a favorite. */
export const RowChoices: typeof Web.RowChoices = ({ levels, none, version, star }) => (
  <Box dir="column">
    {levels ? <Group of={levels} /> : none ? <Text colour="muted">{none}</Text> : null}
    {version ? <Group of={version} /> : null}
    <Box dir="row"><Button size="sm" variant="ghost" pressed={star.on} aria-label={star.name} onPress={star.onPress}>{star.label}</Button></Box>
  </Box>
);

/** Terminal ModelFoot — turn to all models, set the chosen one, or go on with a marked one. */
export const ModelFoot: typeof Web.ModelFoot = ({ onward, connect, turn, chosen }) => (
  <Box dir="column">
    <Box dir="row" wrap gapX={1}>
      <Button size="sm" variant="ghost" onPress={turn.onPress}>{turn.note ? `${turn.label} (${turn.note})` : turn.label}</Button>
      {connect ? <Button size="sm" variant="ghost" onPress={connect.onPress}>{connect.label}</Button> : null}
    </Box>
    {chosen ? <RowChoices {...chosen} /> : null}
    {onward ? (
      <Box dir="column">
        <Text>{onward.why}</Text>
        <Box dir="row"><Button key={onward.key} size="sm" autoFocus onPress={onward.onPress}>{onward.label}</Button></Box>
      </Box>
    ) : null}
  </Box>
);
