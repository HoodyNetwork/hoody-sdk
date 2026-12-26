// A page a model wrote, shown safely, after the pattern of the kit's MailFrame (kit/data/MailFrame.tsx).
//
// Two walls, each enough on its own: the frame's `sandbox` is empty, so no script runs, no form is sent, no link leaves it
// and it has an origin of its own; and a content policy, put in front of everything the model wrote, lets nothing be
// loaded from outside: only its own styles and pictures that are part of the text. Never loosen either.
import { useStrings } from '@kit';
import strings from '../strings.en.json';
import s from '../feed.module.css';

const POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'";

/** The policy stands before the first byte of the draft: a policy later in the text would come after what it must stop. */
export const framedDraft = (html: string): string => `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${POLICY}"><meta name="referrer" content="no-referrer">${html}`;

/** `fill`: as high as the place it stands in. */
export function DraftFrame({ title, html, fill }: { title: string; html: string; fill?: boolean }) {
  const t = useStrings(strings);
  return <iframe className={s.frame} data-fill={fill ? '' : undefined} title={t('made.frame', { title })} sandbox="" referrerPolicy="no-referrer" allow="" srcDoc={framedDraft(html)} />;
}
