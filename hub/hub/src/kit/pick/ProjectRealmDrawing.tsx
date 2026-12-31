// The drawing over ProjectRealm: two realms as frames that share one computer, and under every computer the coloured label of its one
// project. Decorative: the words under it say the same. The terminal draws none (ProjectRealmDrawing.term.tsx).
import { Icon } from '../icons';
import s from './ProjectRealm.module.css';

/** Where each computer stands, and which of the two projects it is in. The third is in both realms. */
const COMPUTERS = [[34, 'a'], [84, 'a'], [140, 'a'], [196, 'b'], [246, 'b']] as const;

export function ProjectRealmDrawing() {
  return (
    <svg className={s.drawing} viewBox="0 0 280 84" aria-hidden="true" focusable="false">
      <rect className={s.realm} x="1" y="1" width="168" height="68" />
      <rect className={s.realm} x="111" y="15" width="168" height="68" />
      {COMPUTERS.map(([x, project]) => (
        <g key={x} transform={`translate(${x - 16} 20)`}>
          {/* The frame gives the kit's sign its size: inside a drawing the sign fills whatever it stands in. */}
          <svg className={s.computer} width="32" height="32"><Icon name="computer" /></svg>
          <rect className={project === 'a' ? s.projectA : s.projectB} x="2" y="35" width="28" height="5" />
        </g>
      ))}
    </svg>
  );
}

/** The label of a project, as the drawing has it. */
export function ProjectMark() {
  return <svg className={s.mark} viewBox="0 0 20 16" aria-hidden="true" focusable="false"><rect className={s.projectA} x="1" y="5" width="18" height="6" /></svg>;
}

/** The frame of a realm, as the drawing has it. */
export function RealmMark() {
  return <svg className={s.mark} viewBox="0 0 20 16" aria-hidden="true" focusable="false"><rect className={s.realm} x="1" y="1" width="18" height="14" /></svg>;
}
