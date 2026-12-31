// SSH keys for an account with no server: computers with the key each one takes and a sign-in from one's own terminal, and the way to
// a server (noserver ServerPitch). Names of computers and of keys are never translated.
import { useStrings } from "@kit";
import { Rows, ThingRow } from "@kit/look";
import type { ReactNode } from "react";
import { Cut, CutPane, Desk, DeskWindow, ServerPitch, screens } from "../../noserver/links";
import strings from "./pitch.strings.en.json";

export function SshPitch({ before }: { before: ReactNode }) {
  const t = useStrings(strings);
  const list = (chosen: boolean) => (
    <Rows label={t("list")}>
      <ThingRow sign="computer" name="web-app" line="you@workstation" end="ED25519" selected={chosen} />
      <ThingRow sign="computer" name="staging" line="you@workstation" end="ED25519" />
      <ThingRow sign="computer" name="build-box" line={t("none")} />
    </Rows>
  );
  return (
    <ServerPitch
      title={t("title")}
      why={t("why")}
      fact="computers"
      now={["vault", "mail", "ready"]}
      before={before}
      example={list(false)}
      wide={
        <Cut list={list(true)}>
          <CutPane name="web-app" flush>
            <Desk>
              <DeskWindow screen={screens.SSH_LOGIN} />
              <DeskWindow screen={screens.APP_CODE} second />
            </Desk>
          </CutPane>
        </Cut>
      }
    />
  );
}
