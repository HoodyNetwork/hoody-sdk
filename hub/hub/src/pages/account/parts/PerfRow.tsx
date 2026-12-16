// Performance mode in This browser: the same per-browser switch as the account menu (kit/perf.ts).
import { SettingSwitch, usePerf, useStrings } from '@kit';
import perfStrings from '@kit/perf.strings.en.json';

/** Per-browser performance mode switch row. */
export function PerfRow() {
  const tp = useStrings(perfStrings);
  const perf = usePerf();
  return <SettingSwitch label={tp('perf.label')} help={tp('perf.help')} isSelected={perf.on} onChange={perf.set} />;
}
