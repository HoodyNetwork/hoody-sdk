// The Export dialog (what, format, visitor addresses; progress and the done lines replace the
// body) and the Save-view dialog; both are forms, so both use the kit Dialog.
import { Checkbox, Dialog, PanelNote, OutcomeBanner, RadioGroup, Spinner, TextField, formatNumber } from '@kit';
import { useEffect, useRef, useState } from 'react';
import type { ExportState, Logs, Snapshot, TextLine } from '../controller';
import { isKit } from '../logic';
import type { Format } from '../export';
import s from './Logs.module.css';
import type { T } from './words';

const lineText = (t: T, l: TextLine) => t(l.key as never, l.vars);

export function ExportDialog({ t, snap, logs, isOpen, onClose }: { t: T; snap: Snapshot; logs: Logs; isOpen: boolean; onClose: () => void }) {
  const [format, setFormat] = useState<Format>('txt');
  const [what, setWhat] = useState<'view' | 'all'>('view');
  const [ips, setIps] = useState(false);
  // Off again at each opening: a file with keys in it is asked for every time.
  const [addresses, setAddresses] = useState(false);
  if (!isOpen && addresses) setAddresses(false);
  const src = snap.v.source;
  const x: ExportState = snap.exporting;
  const kit = isKit(src);
  // "Everything" is a choice only where the dialog offers it: a choice kept from another source never applies here.
  const offersAll = kit || src === 'changes';
  const working = x.status === 'working';
  const done = x.status === 'done';
  // Back closes the sheet through the route, without a press on Cancel.
  const wasOpen = useRef(isOpen);
  useEffect(() => {
    if (wasOpen.current && !isOpen) {
      if (working) logs.cancelExport();
      else logs.resetExport();
    }
    wasOpen.current = isOpen;
  }, [isOpen, logs, working]);
  const close = () => {
    wasOpen.current = false;
    if (working) logs.cancelExport();
    else logs.resetExport();
    onClose();
  };
  return (
    <Dialog sign="logs"
      isOpen={isOpen}
      onOpenChange={(o) => { if (!o) close(); }}
      overlayId="logs-export"
      title={t('ex.title')}
      why={t('ex.why')}
      centered
      size="lg"
      primaryIcon={done ? 'check' : 'download'}
      primaryLabel={done ? t('act.close') : t('ex.go')}
      busy={working}
      onPrimary={() => { if (done) close(); else logs.startExport({ format, all: offersAll && what === 'all', ips, addresses }); }}
    >
      <div className={s.dialogBody}>
        {x.status === 'idle' || x.status === 'error' ? (
          <>
            {offersAll && (
              <RadioGroup
                variant="cards"
                columns={2}
                orientation="vertical"
                label={t('ex.what')}
                value={what}
                onChange={setWhat}
                options={[
                  { value: 'view', icon: 'filter', label: t('ex.view'), description: t('ex.viewHelp') },
                  { value: 'all', icon: 'logs', label: t('ex.allShort'), description: t('ex.allHelp') },
                ]}
              />
            )}
            <RadioGroup variant="cards" columns={2} orientation="vertical" label={t('ex.format')} value={format} onChange={setFormat} options={[{ value: 'txt', icon: 'file', label: t('ex.txt'), description: t('ex.txtHelp') }, { value: 'jsonl', icon: 'file-code', label: t('ex.jsonl'), description: t('ex.jsonlHelp') }]} />
            {kit && <Checkbox label={t('ex.ips')} isSelected={ips} onChange={setIps} />}
            {src !== 'changes' && <Checkbox label={t('ex.addresses')} description={t('ex.addressesHelp')} isSelected={addresses} onChange={setAddresses} />}
            <PanelNote icon="lock">{t(src === 'programs' ? 'ex.sizeProgram' : 'ex.size')}</PanelNote>
            {x.status === 'error' && <OutcomeBanner kind="failed" body={t(x.key as never)} />}
          </>
        ) : working ? (
          <Spinner label={t('ex.working', { count: x.rows, n: formatNumber(x.rows) })} />
        ) : (
          <OutcomeBanner kind="done" title={lineText(t, x.lines[0] as TextLine)} body={x.lines.length > 1 ? x.lines.slice(1).map((l) => lineText(t, l)).join(' ') : null} />
        )}
      </div>
    </Dialog>
  );
}

export function SaveViewDialog({ t, logs, isOpen, onClose, onSaved }: { t: T; logs: Logs; isOpen: boolean; onClose: () => void; onSaved: (name: string) => void }) {
  const [name, setName] = useState('');
  const [bad, setBad] = useState<'name' | 'kept' | false>(false);
  // Closing changes the address, which the window refuses while a typed name would be lost: so it closes after the name is gone.
  const [closing, setClosing] = useState(false);
  useEffect(() => { if (closing) { setClosing(false); onClose(); } }, [closing, onClose]);
  const close = () => { setName(''); setBad(false); setClosing(true); };
  return (
    <Dialog sign="logs"
      isOpen={isOpen}
      onOpenChange={(o) => { if (!o) close(); }}
      overlayId="logs-save-view"
      title={t('v.save')}
      dirty={name !== ''}
      guardParams={['sheet']}
      centered
      primaryIcon="check"
      primaryLabel={t('v.saveGo')}
      onPrimary={() => {
        const r = logs.saveView(name);
        if (r !== true) { setBad(r); return; }
        onSaved(name.trim());
        close();
      }}
    >
      <div className={s.dialogBody}>
        <TextField label={t('v.name')} description={t('v.saveHolds')} value={name} onChange={(v) => { setName(v); setBad(false); }} maxLength={40} errorMessage={bad ? t(bad === 'kept' ? 'v.notKept' : 'v.bad') : undefined} />
      </div>
    </Dialog>
  );
}
