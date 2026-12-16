// AccountModelSelect: a model from the Hoody AI catalogue (GET /api/v1/ai/models), for a feature the account pays
// for from its AI credit (a mailbox's AI filter). It is not the AI tab's chooser: it needs no computer, reads no agent
// catalogue and never offers a provider setup step or a key.
//
// - No model is preselected: `value` stays null until the person picks one (the caller keeps the feature off until
//   then). The default model rule (hoody-ai/hoody-free) does not apply here: that model is not in this catalogue.
// - `hasClaudePlan` is taken for the choosers' common shape and ignored: a Claude plan pays for chats Claude Code runs,
//   never for the Hoody AI catalogue, so this chooser has no plan way to offer.
// - States: loading (the select is off and says so), failed (the select is off, then the error's words with Try
//   again), empty (off, one sentence), ready. A chosen id the catalogue no longer lists stays shown, marked as no
//   longer offered, so the person sees what is set and can change it.
// - One read for every chooser on screen (a shared query, five minutes fresh). The answer is read by
//   accountModelsOf (AccountModelSelect.pure.ts); options are grouped by maker, each shows its name and its id.
import { useMemo } from 'react';
import { aiModelsRoute, defineQuery, type QueryDef } from '@core';
import { ErrorState } from '../states/States';
import { useStrings } from '../strings';
import { Select, type Option } from '../forms/more';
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
  /** Accepted for the choosers' common shape; ignored: a Claude plan does not pay for the Hoody AI catalogue. */
  hasClaudePlan?: boolean;
}

/** Select a model available to the current account. */
export function AccountModelSelect({ label, value, onChange, isDisabled, description }: AccountModelSelectProps) {
  const t = useStrings(strings);
  const q = catalogue().use();
  const models = q.data;
  const options = useMemo((): Option[] => {
    const rows: Option[] = (models ?? []).map((m) => ({ value: m.id, label: m.name, description: m.id, ...(m.maker ? { group: m.maker } : {}) }));
    if (value !== null && models && !models.some((m) => m.id === value)) rows.unshift({ value, label: value, description: t('gone') });
    return rows;
  }, [models, value, t]);
  const ready = Array.isArray(models) && models.length > 0;
  // Keep the maker and exact id (or the retired status) readable with the popup closed.
  const chosen = value !== null && models ? options.find((row) => row.value === value) : undefined;
  const detail = chosen && (chosen.description !== chosen.label || chosen.description === t('gone')) ? chosen.description : undefined;
  const placeholder = q.isPending ? t('loading') : ready ? t('placeholder') : models !== undefined && models !== null ? t('none') : t('placeholder');
  return (
    <>
      <Select
        indicator="radio"
        label={label}
        description={[description, detail].filter(Boolean).join(' · ') || undefined}
        options={options}
        value={value ?? undefined}
        onChange={onChange}
        placeholder={placeholder}
        isDisabled={isDisabled || !ready}
      />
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
