// The maintenance panel at boot: the Hoody API is under maintenance (core/maintenance.ts, its one source: the status
// read) and the boot found it so before any identity. app/main.tsx draws this alone (no shell behind it, so nothing
// queries). The panel itself is notices.tsx's MaintenancePanel, the one CoreNotices draws first over a booted shell;
// LockNotices shows the same words over the lock. It goes away when a read says the work is done; core-boot decides
// whether the page reloads then.
import { useMaintenance } from '@core/shell';
import { MaintenancePanel } from './notices';

export { MaintenancePanel };

/** app/main.tsx, a boot that found the Hoody under maintenance: the panel alone (no shell behind it). */
export function MaintenanceBoot() {
  const m = useMaintenance();
  return m.on ? <MaintenancePanel reason={m.reason} /> : null;
}
