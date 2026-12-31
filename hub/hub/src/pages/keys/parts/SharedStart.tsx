// Shared access without a share, on the web: what it is good for, and three ways to begin. Each opens the share form with
// that access chosen; nothing is made before its Review.
import { useStrings, type PixelSignName } from "@kit";
import { EmptyScene, ThingTiles } from "@kit/look";
import type { ReactNode } from "react";
import strings from "../strings.en.json";
import m from "./SshWeb.module.css";

export type FirstShare = "see" | "act" | "work";
const FIRST: readonly { id: FirstShare; sign: PixelSignName }[] = [
  { id: "see", sign: "screen" },
  { id: "act", sign: "bolt" },
  { id: "work", sign: "terminal" },
];

export function SharedStart({ action, onStart }: { action: ReactNode; onStart: (start: FirstShare) => void }) {
  const t = useStrings(strings);
  return (
    <div className={m.start}>
      <EmptyScene scene="account" title={t("share.first.title")} why={t("share.first.body")} action={action} />
      <div className={m.pad}>
        <ThingTiles
          label={t("share.can")}
          items={FIRST.map(({ id, sign }) => ({ id, sign, name: t(`share.start.${id}`), words: t(`share.preset.${id}`), onPress: () => onStart(id) }))}
        />
      </div>
    </div>
  );
}
