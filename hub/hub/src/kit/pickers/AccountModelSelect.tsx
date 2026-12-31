// AccountModelSelect: a model from the Hoody AI catalogue (GET /api/v1/ai/models), for a feature the account pays
// for from its AI credit (a mailbox's AI filter). The list is the Hub's one model list (kit/pick ModelPick); only its
// rows come from the account: it needs no computer, reads no agent catalogue and never offers a provider setup step
// or a key.
//
// - No model is preselected: `value` stays null until the person picks one (the caller keeps the feature off until
//   then). The default model rule (hoody-ai/hoody-free) does not apply here: that model is not in this catalogue.
// - No thinking level: this feature takes none.
// - States: loading (the field is off and says so), failed (the field is off, then the error's words with Try
//   again), empty (off, one sentence), ready. A chosen id the catalogue no longer lists stays shown, marked as no
//   longer offered, so the person sees what is set and can change it.
// - One read for every chooser on screen (a shared query, five minutes fresh). The answer is read by
//   accountModelsOf (AccountModelSelect.pure.ts).
import { useMemo } from 'react';
import { aiModelsRoute, defineQuery, type QueryDef } from '@core';
import { ModelPick, type PickModel } from '../pick/ModelPick';
import { PickField } from '../pick/PickField';
import { ErrorState } from '../states/States';
import { useStrings } from '../strings';
import { accountModelsOf, type AccountModel } from './AccountModelSelect.pure';
import strings from './AccountModelSelect.strings.en.json';

export type { AccountModel } from './AccountModelSelect.pure';

// Declared on first use, so loading this module runs nothing (the kit's side-effect-free rule).
let read: QueryDef<void, AccountModel[] | null> | null = null;
const catalogue = (): QueryDef<void, AccountModel[] | null> =>
  (read ??= defineQuery(aiModelsRoute, { select: (r): AccountModel[] | null => accountModelsOf(r), staleTime: 5 * 60_000 }));

export interface AccountModelSelectProps {
  /** The visible label ("Model"). */
  label: string;
  /** The chosen model id, or null while none is chosen (never preselected). */
  value: string | null;
  /** The id the person picked. */
  onChange: (id: string) => void;
  /** Prevent interaction while keeping the control visible. */
  isDisabled?: boolean;
  /** Help under the field (what the model is used for, that it is paid from AI credit). */
  description?: string;
}

const rowOf = (id: string, label: string, maker: string): PickModel => ({ spec: id, label, providerId: maker, providerLabel: maker, ready: 'ready', source: 'provider', pay: 'ai_credit' });

/** Select a model available to the current account. */
export function AccountModelSelect({ label, value, onChange, isDisabled, description }: AccountModelSelectProps) {
  const t = useStrings(strings);
  const q = catalogue().use();
  const models = q.data;
  const rows = useMemo((): PickModel[] => {
    const all = (models ?? []).map((m): PickModel => ({ ...rowOf(m.id, m.name, m.maker), window: m.context ?? null }));
    if (value !== null && models && !models.some((m) => m.id === value)) all.unshift({ ...rowOf(value, value, value.includes('/') ? value.slice(0, value.indexOf('/')) : ''), disabledReason: t('gone') });
    return all;
  }, [models, value, t]);
  const ready = Array.isArray(models) && models.length > 0;
  const gone = ready && value !== null && !models.some((m) => m.id === value);
  const placeholder = q.isPending ? t('loading') : models?.length === 0 ? t('none') : t('placeholder');
  return (
    <>
      <PickField label={label} description={[description, gone ? t('gone') : undefined].filter(Boolean).join(' · ') || undefined}>
        {(field) => <ModelPick {...field} models={rows} value={ready && value !== null ? value : undefined} onChange={(id) => onChange(id)} placeholder={placeholder} isDisabled={isDisabled || !ready} />}
      </PickField>
      {q.isError && <ErrorState size="compact" title={t('failed')} error={q.error} onRetry={() => void q.refetch()} />}
      {!q.isError && models === null && (
        <ErrorState
          size="compact"
          title={t('failed')}
          onRetry={() => void q.refetch()}
          /* noDetails: the answer was not the catalogue's shape; nothing in it is worth showing */
        />
      )}
    </>
  );
}
