// The website's own machines (hoody.com/pricing): Plus the yellow box, Pro the dark stack, Bare metal the rack on wheels. Each is
// put together from the same layers at the same heights as there; the print, the name and the display are drawn over the lid.
import type { CSSProperties, ReactNode } from 'react';
import casters from '@kit/machine/art/casters.svg';
import metalCap from '@kit/machine/art/metal-cap.webp';
import metalRack from '@kit/machine/art/metal-rack.webp';
import citron from '@kit/machine/art/shell-citron.webp';
import gasket from '@kit/machine/art/shell-gasket.webp';
import graphite from '@kit/machine/art/shell-graphite.webp';
import moduleLayer from '@kit/machine/art/shell-module.webp';
import pedestal from '@kit/machine/art/shell-pedestal.webp';
import sled from './machines/metal-sled.webp';
import s from './lineup.module.css';

export type MachineKind = 'plus' | 'pro' | 'bare';

/** How high each layer sits, in percent of the drawing's width. */
const LAYERS: Record<'plus' | 'pro', readonly (readonly [string, number])[]> = {
  plus: [[pedestal, 0], [moduleLayer, 2], [gasket, 11.125], [citron, 13.5]],
  pro: [[pedestal, 0], [moduleLayer, 2], [gasket, 11.125], [moduleLayer, 13.5], [gasket, 22.625], [graphite, 25]],
};

const PRINT = 'M-11 -11h4V1h-4zM7 -11h4V1H7zM-7 1H7V5H-7zM-11 5h4v6h-4zM7 5h4v6H7z';
const WORD = [
  'M168 88V34H178V56H208V34H218V88H208V66H178V88H168Z',
  'M224 56.72V77.3C224 83.22 228.8 88.02 234.72 88.02H255.3C261.22 88.02 266.02 83.22 266.02 77.3V56.72C266.02 50.8 261.22 46 255.3 46H234.72C228.8 46 224 50.8 224 56.72ZM256 78H234V56H256V78Z',
  'M272 56.72V77.3C272 83.22 276.8 88.02 282.72 88.02H303.3C309.22 88.02 314.02 83.22 314.02 77.3V56.72C314.02 50.8 309.22 46 303.3 46H282.72C276.8 46 272 50.8 272 56.72ZM304 78H282V56H304V78Z',
  'M320 56.72V77.3C320 83.22 324.8 88.02 330.72 88.02H351.3C357.22 88.02 362.02 83.22 362.02 77.3V30H352.02C352.02 30 352.02 35.24 352.02 46H330.74C324.82 46 320.02 50.8 320.02 56.72H320ZM352 78H330V56H352V78Z',
  'M400 46V78H378V46H368V77.28C368 84 372 88 378.72 88H400C400 88.64 400 96 400 96H376V106H399.28C406 106 410 102 410 95.28V46H400Z',
];

function Lid({ image, kind, up }: { image: string; kind: MachineKind; up: number }) {
  return (
    <span className={s.part} data-lid={kind} style={{ '--up': `${up}%` } as CSSProperties}>
      <img src={image} alt="" draggable={false} />
      <svg className={s.print} viewBox="0 0 800 800"><path d={PRINT} transform={`${kind === 'bare' ? 'translate(10 -319) ' : ''}matrix(.913545 .172863 -.406737 .388257 400 498) scale(17.6)`} /></svg>
      <svg className={s.word} viewBox="168 30 242 76">{WORD.map((d) => <path key={d} d={d} />)}</svg>
      <span className={s.lcd}>{kind === 'bare' ? 'METAL' : kind.toUpperCase()}</span>
    </span>
  );
}

/** `bay`: a small rack in a list, with its own drives drawn in instead of the picture's six. */
export function Machine({ kind, bay }: { kind: MachineKind; bay?: ReactNode }) {
  const layers = kind === 'bare' ? [] : LAYERS[kind];
  return (
    <span className={s.stage} data-small={bay ? '' : undefined} aria-hidden="true">
      <span className={s.shade} />
      <span className={s.model} data-kind={kind}>
        {kind === 'bare' ? (
          <>
            <span className={s.part}><img src={casters} alt="" draggable={false} data-plain="" /><img src={metalRack} alt="" draggable={false} /></span>
            {bay ? <span className={s.part}>{bay}</span> : <span className={s.part} data-bay=""><img src={sled} alt="" draggable={false} data-sled="" /></span>}
            <Lid image={metalCap} kind="bare" up={0} />
          </>
        ) : layers.map(([image, up], i) => i === layers.length - 1
          ? <Lid key={up} image={image} kind={kind} up={up} />
          : <span key={up} className={s.part} style={{ '--up': `${up}%` } as CSSProperties}><img src={image} alt="" draggable={false} /></span>)}
      </span>
    </span>
  );
}
