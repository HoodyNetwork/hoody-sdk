// A key that can move domains (the domains.transfer right): the warning, and the account password the API asks for when
// such a key is made, copied, or edited in a way it counts. The password lives only in the drawer's own state
// and goes only in the one request; a passwordless account proves itself with its two-factor code (core's prompt).
import { Band, ConfirmDialog, FormSection, TextField, useStrings } from "@kit";
import { useState } from "react";
import { useHasPassword } from "../data";
import strings from "../strings.en.json";

/** The right that moves domains to another registrar. */
export const TRANSFER_RIGHT = "domains.transfer";

/** The refusals that belong to the password field (said there, never as a failed request). */
export const PROOF_FIELD_CODES: ReadonlySet<string> = new Set(["CURRENT_PASSWORD_INCORRECT", "CURRENT_PASSWORD_REQUIRED"]);

/** The edit fields the API counts as widening a key (its ESCALATION_FIELDS): an edit of a key that can move domains that
 *  touches one of them needs the proof, as one that gives the key that right. */
export const ESCALATION_FIELDS: readonly string[] = ["permissions", "realm_ids", "expires_at", "is_enabled", "ip_whitelist", "allow_no_realm", "vault_access", "event_access"];

/** Whether a permissions tree grants the right that moves domains. */
export function grantsTransfer(perms: unknown): boolean {
  const d = perms && typeof perms === "object" ? (perms as Record<string, unknown>).domains : undefined;
  return !!d && typeof d === "object" && (d as Record<string, unknown>).transfer === true;
}

export interface TransferProofProps {
  /** The account has a password (false: two-factor only; null: not known, the field shows). */
  hasPassword: boolean | null;
  value: string;
  onChange: (v: string) => void;
  /** The field's error: "required" (Save pressed with none) or a refusal code of PROOF_FIELD_CODES. */
  error?: string;
}

export function TransferProof({ hasPassword, value, onChange, error }: TransferProofProps) {
  const t = useStrings(strings);
  const errorText = error === "required" || error === "CURRENT_PASSWORD_REQUIRED" ? t("tp.required") : error ? t("tp.incorrect") : undefined;
  return (
    <FormSection title={t("tp.title")}>
      <Band tone="warn" icon="warn" /* noDetails: a warning about the right, not a failed request */>
        {hasPassword === false ? t("tp.warnNoPassword") : t("tp.warn")}
      </Band>
      {hasPassword === false ? null : (
        <TextField
          label={t("tp.password")}
          type="password"
          autoComplete="current-password"
          value={value}
          onChange={onChange}
          errorMessage={errorText}
          width="full"
        />
      )}
    </FormSection>
  );
}

/** Resume of a key that can move domains: the warning and the account password (a passwordless account: the warning, then
 *  core's two-factor prompt). `pw` is "" when no password is asked. `error`: a refusal code of PROOF_FIELD_CODES. */
export function ResumeProofDialog({ name, error, onCancel, onConfirm }: { name: string; error?: string; onCancel: () => void; onConfirm: (pw: string) => void }) {
  const t = useStrings(strings);
  const hasPassword = useHasPassword();
  const [pw, setPw] = useState("");
  const asks = hasPassword !== false;
  return (
    <ConfirmDialog
      overlayId="keys-resume-proof"
      isOpen
      onOpenChange={(o) => !o && onCancel()}
      title={t("tp.resumeTitle", { name })}
      body={asks ? t("tp.resumeBody") : t("tp.resumeBodyNoPassword")}
      confirmLabel={t("tp.resumeGo")}
      confirmDisabled={asks && pw === ""}
      confirmDisabledReason={t("tp.required")}
      onConfirm={() => onConfirm(asks ? pw : "")}
    >
      {asks ? (
        <TextField
          label={t("tp.password")}
          type="password"
          autoComplete="current-password"
          value={pw}
          onChange={setPw}
          errorMessage={error ? (error === "CURRENT_PASSWORD_REQUIRED" ? t("tp.required") : t("tp.incorrect")) : undefined}
          width="full"
        />
      ) : null}
    </ConfirmDialog>
  );
}
