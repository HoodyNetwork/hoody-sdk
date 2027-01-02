// Sign-in by device code on the AI page, ChatGPT's and Grok's: the kit's CodeStep with this page's words. A sign-in that
// finishes, here or after the step was left, re-reads the page, so it shows connected.
import { providers } from '@core';
import { CodeStep, grokEnd, grokStep, grokUnused, useStrings, type CodeStepProps } from '@kit';
import strings from '../strings.en.json';
import { errorText } from '../words';
import { useAi, useStepApi } from './ctx';

interface StepProps { onSigned: () => void; onBack: () => void }

/** Show the sign-in code and read the result until sign-in settles or the person cancels. */
function PageCodeStep({ onSigned, onBack, name, words, ...rest }: StepProps & Pick<CodeStepProps, 'provider' | 'name' | 'endText' | 'unusedText' | 'takesUnread'> & { words?: (key: Parameters<CodeStepProps['t']>[0]) => string | null }) {
  const t = useStrings(strings);
  const { env, reload } = useAi();
  const api = useStepApi();
  return (
    <CodeStep
      {...rest}
      api={api}
      env={env}
      name={name}
      t={(key) => words?.(key) ?? t(key === 'gpt.gives' ? 'connect.chatgpt' : key === 'gpt.back' ? 'connect.back' : key)}
      leftWords={() => ({ title: t('gpt.leftTitle', { provider: name }), body: t('gpt.leftBody'), check: t('gpt.leftCheck') })}
      onSigned={() => {
        reload();
        onSigned();
      }}
      onSignedLate={reload}
      onBack={onBack}
      refusedText={(err) => errorText(err, { write: true }).text}
    />
  );
}

export const GptStep = (p: StepProps) => <PageCodeStep {...p} provider="openai" name="ChatGPT" takesUnread />;

/** What xAI decides was said where this way was chosen (Connect). A login nobody could read before stays "may have gone through". */
export const GrokStep = (p: StepProps) => <PageCodeStep {...p} provider={providers.XAI} name={providers.GROK_NAME} words={grokStep} endText={grokEnd} unusedText={grokUnused} />;
