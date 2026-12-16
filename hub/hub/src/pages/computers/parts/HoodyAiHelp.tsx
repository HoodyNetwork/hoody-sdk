// How a computer's programs use Hoody AI: its OpenAI-compatible base URL, the not-secret `computer-` key, where it
// answers, and a first request to copy. One explainer, two forms:
//   - HoodyAiHelp: a `?` button beside a "Hoody AI" label (the Overview's Features switch, the Get a computer switch)
//     that opens it in a popover beside the row (a full-screen sheet on a phone). Put it in the row's `info` slot,
//     beside the label and outside the element that names the switch, so the switch keeps "Hoody AI" as its name.
//   - HoodyAiExplainer: the same words and code in the page (the API page's "Hoody AI endpoint" way).
// The host follows the Hub's platform (HoodyAiHelp.pure.ts); the model is the free one, by the id the Hub shows for it.
import { CodeBlock, CodeLine, IconButton, Popover, Stack, currentPlatformHosts, useStringParts, useStrings } from '@kit';
import { providers } from '@core';
import strings from '../strings.en.json';
import { HOODY_AI_EXAMPLE_KEY, HOODY_AI_KEY_PREFIX, hoodyAiBaseUrl, hoodyAiCurl } from './HoodyAiHelp.pure';

/** The explainer's lines, base URL and example, in the page or inside the popover. */
export function HoodyAiExplainer() {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const base = hoodyAiBaseUrl(currentPlatformHosts());
  return (
    <Stack gap={3}>
      {/* align start: the base URL's box is as wide as the URL, its Copy right after it. */}
      <Stack gap={2} align="start">
        <p>{t('hoodyai.what')}</p>
        <CodeLine value={base} copyLabel={t('hoodyai.copyBase')} />
      </Stack>
      <p>{tp('hoodyai.key', { prefix: <code translate="no">{HOODY_AI_KEY_PREFIX}</code>, example: <code translate="no">{HOODY_AI_EXAMPLE_KEY}</code> })}</p>
      <p>{t('hoodyai.where')}</p>
      <p>{t('hoodyai.why')}</p>
      <CodeBlock header={t('hoodyai.example')} label={t('hoodyai.example')} lang="shell" wrap code={hoodyAiCurl(base, providers.FREE)} />
    </Stack>
  );
}

/** The `?` beside a "Hoody AI" label: opens the explainer beside the row, where the whole height of the screen is free. */
export function HoodyAiHelp() {
  const t = useStrings(strings);
  const label = t('hoodyai.help');
  return (
    <Popover
      trigger={<IconButton icon="help" size="xs" variant="ghost" label={label} />}
      label={label}
      title={t('hoodyai.title')}
      width="picker"
      phone="sheet"
      placement="end"
    >
      <HoodyAiExplainer />
    </Popover>
  );
}
