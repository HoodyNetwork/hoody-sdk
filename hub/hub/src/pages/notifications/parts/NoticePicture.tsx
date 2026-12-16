// A notice's picture in the inspector, above its words: the one place the Hub draws one (never in a list row, the bar
// or the terminal, which show its words). One picture for the theme the page is drawn in (the dark variant in the dark
// theme when there is one, else the light picture on the kit's quiet fill), so one picture is fetched. Its address
// comes from core (noticeImageSrc: built from the id, never read from the wire). Where there is no address (the
// one-file Hub) or the picture does not load, its words show instead, muted: "Picture: <alt>" (kit Picture).
import type { ReactNode } from 'react';
import { noticeImageSrc, type NotificationImage } from '@core';
import { Picture, useDocumentTheme, useStrings } from '@kit';
import strings from '../strings.en.json';

/** First-strong isolate and its end: the picture's words keep their own direction inside the sentence. */
const FSI = '\u2068';
const PDI = '\u2069';

export function NoticePicture({ picture }: { picture: NotificationImage }): ReactNode {
  const t = useStrings(strings);
  const theme = useDocumentTheme();
  const href = noticeImageSrc(theme === 'dark' && picture.darkId ? picture.darkId : picture.id);
  return <Picture href={href} alt={picture.alt} width={picture.width} height={picture.height} caption={t('notice.picture', { alt: FSI + picture.alt + PDI })} />;
}
