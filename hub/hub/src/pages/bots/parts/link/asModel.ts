// A Bot as a model in another app: what each kind of address wants, and the finished settings for apps this was tried with. The two
// base URLs differ on purpose: at the Bot's own address the OpenAI one answers only with /v1, the Anthropic one only without it.
// The key is never in a file here, only the name of the variable that holds it.
import type { CodeBlockProps, IconName } from '@kit';
import { botOrigin } from '../../logic';

export type ModelDoor = 'openai' | 'anthropic';
export const MODEL_DOORS: readonly ModelDoor[] = ['openai', 'anthropic'];

/** The base URL as that kind of app wants it; '' for a link without a plain https address. */
export function modelBase(url: string, door: ModelDoor): string {
  const host = botOrigin(url)?.slice(0, -1);
  return host ? (door === 'openai' ? `${host}/v1` : host) : '';
}

export type ModelApp = 'opencode' | 'hermes' | 'webui' | 'claude' | 'codex';
export const MODEL_APPS: readonly { id: ModelApp; name: string; door: ModelDoor; /** Its own mark, where the Hub has it. */ icon?: IconName }[] = [
  { id: 'opencode', name: 'OpenCode', door: 'openai', icon: 'opencode' },
  { id: 'hermes', name: 'Hermes', door: 'openai' },
  { id: 'webui', name: 'Open WebUI', door: 'openai' },
  { id: 'claude', name: 'Claude Code', door: 'anthropic', icon: 'claude' },
  { id: 'codex', name: 'Codex', door: 'openai', icon: 'openai' },
];

export interface AppFile { /** The file it goes into, or null: typed into a terminal. */ file: string | null; lang: CodeBlockProps['lang']; code: string }

const q = (s: string) => JSON.stringify(s);

/** The settings of an app with this Bot's address and model in them. Open WebUI has none: it is set up on its own page. */
export function appFile(app: Exclude<ModelApp, 'webui'>, url: string, model: string, name: string): AppFile {
  const openai = modelBase(url, 'openai');
  switch (app) {
    case 'opencode':
      return {
        file: 'opencode.json', lang: 'json',
        code: JSON.stringify({ // reason: a settings file shown and copied as it is
          $schema: 'https://opencode.ai/config.json',
          model: `hoody/${model}`,
          provider: { hoody: { npm: '@ai-sdk/openai-compatible', name: 'Hoody Bot', options: { baseURL: openai, apiKey: '{env:HOODY_BOT_KEY}' }, models: { [model]: { name } } } },
        }, null, 2),
      };
    case 'hermes':
      return {
        file: '~/.hermes/config.yaml', lang: 'yaml',
        code: ['model:', `  default: ${q(model)}`, '  provider: custom:hoody-bot', 'providers:', '  hoody-bot:', '    name: Hoody Bot', `    base_url: ${q(openai)}`, '    key_env: HOODY_BOT_KEY', `    default_model: ${q(model)}`].join('\n'),
      };
    case 'claude':
      return {
        file: null, lang: 'shell',
        code: [`export ANTHROPIC_BASE_URL=${modelBase(url, 'anthropic')}`, 'export ANTHROPIC_API_KEY="$HOODY_BOT_KEY"', 'export CLAUDE_CODE_ENABLE_PROMPT_SUGGESTION=false', `claude --model ${model}`].join('\n'),
      };
    case 'codex':
      return {
        file: '~/.codex/bot.config.toml', lang: 'toml',
        code: [`model = ${q(model)}`, 'model_provider = "hoody"', '', '[model_providers.hoody]', 'name = "Hoody Bot"', `base_url = ${q(openai)}`, 'env_key = "HOODY_BOT_KEY"', 'wire_api = "responses"'].join('\n'),
      };
  }
}
