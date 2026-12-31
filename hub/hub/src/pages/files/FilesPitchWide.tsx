// Files on a wide page without a server: a project's folder, the file chosen in it, and a second one beside it. File names and what
// is in the files are never translated.
import { CodeBlock, Prose, formatBytes, useStrings } from '@kit';
import { Rows, ThingRow } from '@kit/look';
import { Cut, CutPane } from '../noserver/links';
import strings from './pitch.strings.en.json';
import { KindSign } from './places/KindSign';

const CODE = `// Try a failed upload three times.
export async function upload(file: File) {
  for (let tries = 0; tries < 3; tries++) {
    const res = await send(file);
    if (res.ok) return res.json();
    await wait(2 ** tries * 500);
  }
  throw new Error('The upload failed.');
}`;
const README = `## my-project

A small tool for big log files. It runs in your terminal.

- \`npm install\`
- \`npm run dev\`
- \`npm test\``;

export function FilesPitchWide() {
  const t = useStrings(strings);
  return (
    <Cut
      list={(
        <Rows label={t('list')}>
          <ThingRow sign="folder" name="src" line={t('folder')} />
          <ThingRow sign="folder" name="tests" line={t('folder')} />
          <ThingRow mark={<KindSign kind="text" label="upload.ts" size={24} />} name="upload.ts" end={formatBytes(4_100)} selected />
          <ThingRow mark={<KindSign kind="text" label="README.md" size={24} />} name="README.md" end={formatBytes(2_300)} />
          <ThingRow mark={<KindSign kind="image" label={t('image')} size={24} />} name="logo.png" line={t('image')} end={formatBytes(48_000)} />
          <ThingRow mark={<KindSign kind="pdf" label={t('pdf')} size={24} />} name="report.pdf" line={t('pdf')} end={formatBytes(482_000)} />
        </Rows>
      )}
    >
      <CutPane name="upload.ts" end={formatBytes(4_100)}><CodeBlock code={CODE} lang="ts" noCopy /></CutPane>
      <CutPane name="README.md" end={formatBytes(2_300)} third><Prose text={README} /></CutPane>
    </Cut>
  );
}
