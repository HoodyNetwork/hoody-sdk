// The right that changes email settings also deletes messages and whole mailboxes (the API has one right for all of it).
// Its label says so in every language, where a person ticks it and where a key's panel lists it: "Change email settings"
// alone hid it.
import { describe, expect, it } from "vitest";
import ar from "./strings.ar.json";
import de from "./strings.de.json";
import en from "./strings.en.json";
import es from "./strings.es.json";
import fr from "./strings.fr.json";
import id from "./strings.id.json";
import it_ from "./strings.it.json";
import ja from "./strings.ja.json";
import ko from "./strings.ko.json";
import ptBR from "./strings.pt-BR.json";
import tr from "./strings.tr.json";
import zhHans from "./strings.zh-Hans.json";

/** Each language's words for "delete" and for mailboxes (the Email page's own). */
const WORDS = [
  ["en", en, "delete", "mailboxes"],
  ["ar", ar, "حذف", "صناديق البريد"],
  ["de", de, "löschen", "Postfächer"],
  ["es", es, "eliminar", "buzones"],
  ["fr", fr, "supprimer", "boîtes mail"],
  ["id", id, "hapus", "kotak email"],
  ["it", it_, "elimina", "caselle email"],
  ["ja", ja, "削除", "メールボックス"],
  ["ko", ko, "삭제", "메일함"],
  ["pt-BR", ptBR, "excluir", "caixas de e-mail"],
  ["tr", tr, "sil", "posta kutularını"],
  ["zh-Hans", zhHans, "删除", "邮箱"],
] as const;

describe("keys: the right that changes email settings", () => {
  it.each(WORDS)("%s: the label says it also deletes messages and mailboxes", (_lang, s, del, boxes) => {
    expect(s["right.mail.manage"]).toContain(del);
    expect(s["right.mail.manage"]).toContain(boxes);
  });
});
