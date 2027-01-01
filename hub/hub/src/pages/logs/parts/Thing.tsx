// What Logs was opened for: the thing by name, one line of what its log says, the way back to it and the way out to all logs. A web
// address also leads to what the program behind it wrote, where the computer names exactly one program on its port.
import { Button, Row, Stack, useStrings } from '@kit';
import { Rows, ThingRow } from '@kit/look'; // the row a thing has on every page; the kit's main entry does not have it
import { useEffect, useState } from 'react';
import type { LogsApi } from '../api';
import strings from '../thing.strings.en.json';
import { programOf } from './Wrote';

export interface ThingProps {
  api: LogsApi;
  kind: 'web' | 'bot' | 'program' | 'script';
  /** Empty for a port, which is named by its number. */
  name: string;
  /** The port a web address opens. */
  port?: number | undefined;
  onBack?: (() => void) | undefined;
  /** Back leads to another thing than this one (the web address its program was opened from). */
  backElsewhere?: boolean;
  onAll: () => void;
  onOutput: (program: string, port?: number) => void;
}

/** The one program on this port, as the computer lists it. */
function useProgramAt(api: LogsApi, port: number | undefined): { id: string; name: string; port?: number } | null {
  const [found, setFound] = useState<{ id: string; name: string; port?: number } | null>(null);
  useEffect(() => {
    setFound(null);
    if (port === undefined) return undefined;
    const ac = new AbortController();
    api.kit('daemon', '/api/v1/daemon/programs', { signal: ac.signal }).then((r) => {
      const list = (r as { programs?: unknown } | null)?.programs;
      const p = Array.isArray(list) ? programOf(list as Parameters<typeof programOf>[0], { port }) : null;
      if (p && !ac.signal.aborted) setFound({ id: String(p.id), name: String(p.name), ...(p.port_range ? { port } : {}) });
    }, () => { /* the address stands without it */ });
    return () => ac.abort();
  }, [api, port]);
  return found;
}

export function Thing({ api, kind, name: named, port, onBack, backElsewhere, onAll, onOutput }: ThingProps) {
  const t = useStrings(strings);
  const name = named || t('port', { port: port ?? 0 });
  const program = useProgramAt(api, port);
  return (
    <Stack gap={2}>
      <Rows label={name}>
        <ThingRow sign={kind === 'script' ? 'scripts' : kind} name={name} line={named && (kind === 'web' || kind === 'bot') ?t('host.why') : undefined} />
      </Rows>
      <Row wrap>
        {onBack && <Button size="sm" icon="arrow-left" chip={false} aria-label={backElsewhere ? undefined : t('backTo', { name })} onPress={onBack}>{t('back')}</Button>}
        {program && <Button size="sm" literal onPress={() => onOutput(program.id, program.port)}>{t('output', { name: program.name })}</Button>}
        <Button size="sm" chip={false} onPress={onAll}>{t('all')}</Button>
      </Row>
    </Stack>
  );
}

/** The same head over a scheduled web request: its runs are all there is, so no line about its log and no program behind it. */
export function ThingHead({ name, onBack, onAll }: { name: string; onBack: () => void; onAll: () => void }) {
  const t = useStrings(strings);
  return (
    <Stack gap={2}>
      <Rows label={name}><ThingRow sign="web" name={name} /></Rows>
      <Row wrap>
        <Button size="sm" icon="arrow-left" chip={false} aria-label={t('backTo', { name })} onPress={onBack}>{t('back')}</Button>
        <Button size="sm" chip={false} onPress={onAll}>{t('all')}</Button>
      </Row>
    </Stack>
  );
}
