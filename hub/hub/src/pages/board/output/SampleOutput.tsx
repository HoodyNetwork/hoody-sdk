// The sample Hub only (never in a real build): what an app that takes long prints, where no computer answers.
import s from './output.module.css';

const LINES = `$ firefox --no-remote --profile /home/user/.mozilla/run
[pkgx] resolving firefox
[pkgx] downloading firefox 146.0  (71.4 MB)
[pkgx] ######################################## 100%
[pkgx] unpacking
(firefox:2214): Gtk-MESSAGE: Failed to load module "canberra-gtk-module"
[GFX1-]: glxtest: libEGL initialize failed
[GFX1-]: No GPUs detected via PCI, using software rendering
*** You are running in headful mode, first start: creating the profile
`;

export function SampleOutput() {
  return <pre className={s.sample} translate="no">{LINES}<i /></pre>; // reason: stands in for a terminal's screen, with its cursor; no code to read or copy
}
