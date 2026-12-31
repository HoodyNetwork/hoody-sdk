// A folder on its way from one machine to another, as a drawing: what gives it, the folder on a line of pixels, what gets it.
// Flow is the large picture over a page or in an empty one; Trail is the line alone, for a row that has its own ends.
import { cx, type PixelSignName } from '@kit';
import { StorageMark } from '../../../kit/data/StorageMark';
import { PixelSign } from '../../../kit/PixelSign';
import s from './flow.module.css';

/** `service`: a storage's kind (the picker's value); it stands there with its own mark, or as the pixel drive when it has none. */
export type FlowEnd = { name: string } & ({ sign: PixelSignName; service?: never } | { service: string; sign?: never });

/** The line of pixels, with a head where it arrives. `still`: nothing gets through now, so it is grey. */
export function Trail({ arrives, still }: { arrives?: boolean; still?: boolean }) {
  return (
    <span className={cx(s.trail, still && s.still)} aria-hidden="true">
      <span className={s.dots} />
      {arrives ? (
        <svg className={s.head} viewBox="0 0 5 9" shapeRendering="crispEdges"><path d="M0 0h1v1h1v1h1v1h1v1h1v1H4v1H3v1H2v1H1v1H0z" /></svg>
      ) : null}
    </span>
  );
}

export function Flow({ from, what, to, still = false, className }: { from: FlowEnd; what: FlowEnd; to: FlowEnd; still?: boolean; className?: string }) {
  return (
    <div className={cx(s.flow, className)}>
      <End {...from} />
      <Trail still={still} />
      <End {...what} />
      <Trail arrives still={still} />
      <End {...to} />
    </div>
  );
}

function End({ sign, service, name }: FlowEnd) {
  return <span className={s.end}>{service === undefined ? <PixelSign name={sign} size={64} /> : <StorageMark kind={service} size={64} />}<span className={s.name}>{name}</span></span>;
}
