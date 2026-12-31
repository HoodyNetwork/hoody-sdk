// The top of the SSH window: the one command that connects, and the key the computer takes now, with its name, its end and
// since when. The same facts, in the same order, as the window on the computer itself (computers/parts/ssh/KeyNow.tsx).
import { CodeBlock, PixelSign, TextButton, When, useStrings } from "@kit";
import strings from "../strings.en.json";
import type { SshRow } from "./SshList";
import { dayUtc } from "./words.pure";
import m from "./SshWeb.module.css";

/** `madeHere`: the key was just made on this page; the steps below hold the command that uses its file, so the short one is left out. */
export function SshNow({ row, onRemove, isDisabled, madeHere = false }: { row: SshRow; onRemove: () => void; isDisabled: boolean; madeHere?: boolean }) {
  const t = useStrings(strings);
  if (!row.key) return null;
  return (
    <div className={m.now}>
      {row.host && !madeHere ? <CodeBlock code={`ssh ${row.host}`} label={t("ssh.host")} prompt wrap lang="shell" /> : null}
      <div className={m.key}>
        <PixelSign name="key" size={20} />
        <span className={m.keyWords}>
          <bdi className={m.keyName}>{row.comment || row.key.algo}</bdi>
          <span className={m.quiet}><bdi>{row.key.detail}</bdi></span>
          {row.added ? <span className={m.quiet}><When at={row.added} text={t("ssh.list.added", { date: dayUtc(row.added) })} /></span> : null}
        </span>
        <TextButton tone="danger" aria-haspopup="dialog" isDisabled={isDisabled} onPress={onRemove}>{t("ssh.remove")}</TextButton>
      </div>
    </div>
  );
}
