// The Hoody Bot in pixels: the black box with the yellow b, white hands. Drawn inside a scene's own svg.
export type Arm = 'up' | 'down' | 'out';

const HAND = [['#14151d', 'M1 0h4v6h-4zM0 1h6v4h-6z'], ['#aeb6bd', 'M1 1h4v4h-4z'], ['#dfe3e4', 'M1 1h3v3h-3zM4 1h1v2h-1z'], ['#858e96', 'M2 4h1v1h-1z']] as const;
const ARMS: Record<'left' | 'right', Record<Arm, readonly [path: string, x: number, y: number]>> = {
  left: { up: ['M-4 9h5v2h-5zM-5 6h2v4h-2z', -7, 1], down: ['M-3 9h4v2h-4zM-4 10h2v4h-2z', -6, 12], out: ['M-5 9h6v2h-6z', -10, 7] },
  right: { up: ['M16 9h5v2h-5zM20 6h2v4h-2z', 18, 1], down: ['M16 9h4v2h-4zM19 10h2v4h-2z', 17, 12], out: ['M16 9h6v2h-6z', 21, 7] },
};

function Hand({ x, y }: { x: number; y: number }) {
  return <g transform={`translate(${x} ${y})`}>{HAND.map(([fill, d]) => <path key={fill} fill={fill} d={d} />)}</g>;
}

/** x and y: the box's top left corner in the scene. `scale` 2 is the main figure, 1 a small one behind. */
export function Bot({ x, y, scale = 2, left = 'down', right = 'down' }: { x: number; y: number; scale?: 1 | 2; left?: Arm; right?: Arm }) {
  const [leftArm, lx, ly] = ARMS.left[left];
  const [rightArm, rx, ry] = ARMS.right[right];
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path fill="#14151d" opacity=".28" d="M-1 21h20v2h-20z" />
      {/* In the dark the arms and legs have the box's light edge, one square wide. */}
      <path fill="none" stroke="var(--world-rim)" strokeWidth="2" d={`M3 14h2v6h-2zM11 14h2v6h-2zM1 19h5v3h-5zM10 19h5v3h-5z${leftArm}${rightArm}`} />
      <path fill="#14151d" d={`M3 14h2v6h-2zM11 14h2v6h-2zM1 19h5v3h-5zM10 19h5v3h-5z${leftArm}${rightArm}`} />
      <path fill="#353945" d="M1 19h4v1h-4zM10 19h4v1h-4z" />
      <path fill="var(--world-rim)" d="M0 -1h17v18h-17zM-1 0h19v16h-19z" />
      <path fill="#14151d" d="M0 1h17v14h-17zM1 0h15v16h-15z" />
      <path fill="#353945" d="M1 1h15v14h-15z" />
      <path fill="#59616a" d="M2 1h12v1h-12zM1 2h1v8h-1z" />
      <path fill="#8a949c" d="M2 1h5v1h-5z" />
      <path fill="#090a0e" d="M1 2h13v13h-13zM2 1h11v1h-11z" />
      <path fill="#14151d" d="M15 4h1v5h-1zM15 12h1v2h-1z" />
      <path fill="#eeff22" d="M3 3h2v8h-2zM5 6h6v2h-6zM11 8h2v3h-2zM5 11h6v2h-6z" />
      <Hand x={lx} y={ly} />
      <Hand x={rx} y={ry} />
    </g>
  );
}
