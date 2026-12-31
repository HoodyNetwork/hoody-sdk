import type * as Web from './ComputerGroup';
import { AreaGroup, AreaRest, AreaRestRow } from '../layouts/AreaGroup';
import { useStrings } from '../strings';
import strings from './ComputerGroup.strings.en.json';

export type { AwayComputer, ComputerGroupProps } from './ComputerGroup';

export const ComputerSquare: typeof Web.ComputerSquare = () => <></>;
export const ComputerGroup: typeof Web.ComputerGroup = ({ page, computer, ...rest }) => <AreaGroup {...rest} id={`${page}.${computer.id}`} name={computer.name} />;
export const ComputersAway: typeof Web.ComputersAway = ({ page, computers, off }) => {
  const t = useStrings(strings);
  return computers.length ? <AreaRest id={`${page}.away`} title={t(off ? 'away.off' : 'away.mixed', { count: computers.length })}>{computers.map((c) => <AreaRestRow key={c.id} name={c.name} state={c.state} />)}</AreaRest> : null;
};
