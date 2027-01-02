// The designer's vendor-word rule. A theme the AI designer proposes may not name another
// provider in its texts (name, reason, label texts). A hit is a refusal sent back as the repair; nothing is
// replaced in place. The lists come from the agent's provider list; words.census.test.ts keeps them complete and
// classified against the pinned dictionary verdicts (fixtures/en-words.ts).
//
// Matching runs on a copy folded with NFKC and lowercase. A single-word id matches a whole token (a maximal run of
// letters and digits); one of them (ANYWHERE_WORD) is also found inside a joined word. A punctuated id matches its parts
// as consecutive tokens, or its joined form as one token. Stated gaps: spaced or hyphenated spellings of a single-word
// id, other scripts, custom provider names, and the exempted ids below.

/** A router service's name, also found inside a joined word ("MyOpenRouterLook"). */
export const ANYWHERE_WORD = 'openrouter';

/** Single-word provider ids of 5+ characters that are refused as whole tokens (brands included). */
export const REFUSED_SINGLE: readonly string[] = [
  'anthropic', 'openai', 'openrouter', 'minimax', 'bedrock', 'typesafe', '302ai', 'abliteratedllm', 'adzuki', 'agentrouter',
  'aiand', 'aigrow', 'aihubmix', 'aimlapi', 'ainetcafe', 'aistupidlevel', 'alibaba', 'anonrouter', 'anyapi', 'apiko',
  'arcee', 'augure', 'auriko', 'autarcho', 'bailing', 'baseten', 'berget', 'blueclaw', 'bothub', 'byteplus', 'cedarllm',
  'cerebras', 'cheapaimodel', 'cheapllm', 'chutes', 'claudinio', 'cloudcode', 'cohere', 'commandcode', 'coralbricks',
  'cortecs', 'crossmodel', 'daoxe', 'deepinfra', 'deepseek', 'digitalocean', 'dinference', 'dothoosh', 'doubleword',
  'ebcloud', 'edenai', 'empiriolabs', 'entrim', 'evroc', 'ezkielyna', 'fastrouter', 'fiftyx', 'fortytwo', 'freemodel',
  'friendli', 'frogbot', 'gisoo', 'gmicloud', 'gnani', 'google', 'graphn', 'greenpt', 'helicone', 'hetzner', 'huggingface',
  'humain', 'impossibl', 'inceptron', 'inferall', 'inferenceapis', 'inferris', 'infersia', 'inferx', 'isoquant',
  'iteracompute', 'jiekou', 'joingonka', 'jzstoken', 'kenari', 'kitani', 'klavo', 'klokintegration', 'korouter', 'kosmik',
  'kunavo', 'lithosai', 'llmgateway', 'llmtr', 'logits', 'longcat', 'lowrouter', 'lucidquery', 'meganova', 'melious',
  'meragpt', 'mistral', 'mixlayer', 'moark', 'modelis', 'modelscope', 'moneo', 'moonshotai', 'munito', 'nearai', 'nebius',
  'neosmith', 'neuralwatt', 'nodecode', 'nokeep', 'nvidia', 'oathbreaker', 'obscurify', 'opencode', 'openreason', 'opper',
  'orcarouter', 'outerlabs', 'ovhcloud', 'paraloncloud', 'pendra', 'perplexity', 'phala', 'poolside', 'powerspring',
  'primalabs', 'proxystacks', 'rayline', 'refuseless', 'requesty', 'respan', 'ruapi', 'runcrate', 'runinfra', 'sakana',
  'sambanova', 'sandbase', 'sarvam', 'saygm', 'scaleway', 'sensenova', 'siliconflow', 'sokkan', 'sparrowcodes', 'stackit',
  'standardcompute', 'steadyrouter', 'stepfun', 'submodel', 'synthorai', 'teamorouter', 'tensorx', 'tenstorrent', 'therouter',
  'thinkingmachines', 'toapis', 'togetherai', 'tokengo', 'tokenharbor', 'tokenify', 'tokenlab', 'tokenrouter', 'tokenwatt',
  'trustedrouter', 'trustedtokens', 'uncensuredai', 'unorouter', 'uplinkswitch', 'upstage', 'vancine', 'vercel',
  'verda', 'vispark', 'vivgrid', 'volcengine', 'vultr', 'wandb', 'xiaomi', 'xpersona', 'xxapi', 'zeldoc', 'zenifra', 'zenmux',
  'zerogpu', 'zhipuai',
];

/** English dictionary words kept refused because they name a well-known AI vendor ("kept as a brand"). */
export const BRANDS: readonly string[] = ['anthropic', 'bedrock', 'cohere', 'google', 'mistral', 'perplexity', 'poolside', 'upstage'];

/** Punctuated provider ids refused as their parts in sequence or their joined form. */
export const REFUSED_PUNCTUATED: readonly string[] = [
  'abliteration-ai', 'aki-io', 'alibaba-cn', 'alibaba-coding-plan', 'alibaba-coding-plan-cn', 'alibaba-token-plan',
  'alibaba-token-plan-cn', 'amd-tokenlab', 'cheapest-token', 'cloudferro-sherlock', 'coralbricks-subscription', 'fireworks-ai',
  'hostinger-router', 'hpc-ai', 'huawei-maas', 'io-net', 'kimi-code-plan-cn', 'kimi-code-plan-global', 'kuae-cloud-coding-plan',
  'llmgateway-providers', 'minimax-cn', 'minimax-cn-coding-plan', 'minimax-coding-plan', 'moonshotai-cn', 'munito-eu',
  'nano-gpt', 'novita-ai', 'ollama-cloud', 'opencode-go', 'qihang-ai', 'qiniu-ai', 'regolo-ai', 'routing-run',
  'scnet-token-plan', 'scx-ai', 'siliconflow-cn', 'stepfun-ai', 'stepfun-ai-step-plan', 'stepfun-step-plan', 'superbot-gg',
  'tencent-coding-plan', 'tencent-token-plan', 'tencent-token-plan-intl', 'tencent-tokenhub', 'umans-ai',
  'umans-ai-coding-plan', 'volcengine-coding-plan', 'xiaomi-token-plan-ams', 'xiaomi-token-plan-cn', 'xiaomi-token-plan-sgp',
  'zai-coding-plan', 'zhipuai-coding-plan',
];

export type ExemptReason = 'english' | 'common-name' | 'short-word' | 'short-code' | 'short-gap' | 'english-parts' | 'own-product';

/** Provider ids the rule does not refuse, each with its reason. */
export const EXEMPT: Readonly<Record<string, ExemptReason>> = {
  // English words (a dictionary stem, or added by hand): a theme may say "liquid", "prime" or "modal".
  abacus: 'english', above: 'english', adaption: 'english', ambient: 'english', boundless: 'english', concentrate: 'english',
  frequency: 'english', hopper: 'english', hubris: 'english', hyper: 'english', inception: 'english', infer: 'english',
  inference: 'english', jalapeno: 'english', kimchi: 'english', liquid: 'english', lyceum: 'english', mallard: 'english',
  modal: 'english', modular: 'english', morph: 'english', phase: 'english', pioneer: 'english',
  prime: 'english', reflection: 'english', subconscious: 'english', synthetic: 'english', tinfoil: 'english',
  unbiased: 'english', unrestricted: 'english', wallaby: 'english', wally: 'english',
  // Capitalised place or person names in the dictionary (fixtures/en-words.ts PROPER_NOUNS): "Venice" is a fine theme name.
  agnes: 'common-name', crusoe: 'common-name', pareto: 'common-name', venice: 'common-name',
  // Under 5 characters (the >=5 rule): an English word or common name.
  bee: 'short-word', echo: 'short-word', kilo: 'short-word', meta: 'short-word', nan: 'short-word', nova: 'short-word',
  poe: 'short-word', watt: 'short-word',
  // Under 5 characters: an abbreviation or code a whole-token match would hit in labels across 12 locales.
  amd: 'short-code', oci: 'short-code', xai: 'short-code', zai: 'short-code', zro: 'short-code', inco: 'short-code',
  subq: 'short-code',
  // Under 5 characters: a short non-word, accepted as a stated gap (groq, mimo are recognisable and pass).
  aipg: 'short-gap', aixy: 'short-gap', bumo: 'short-gap', drun: 'short-gap', engy: 'short-gap', groq: 'short-gap',
  keln: 'short-gap', mimo: 'short-gap', ofox: 'short-gap', sagg: 'short-gap',
  // Punctuated ids whose parts (or joined form) are all English: "an AI router", "stepping stone".
  'ai-router': 'english-parts', 'cline-pass': 'english-parts', 'confidential-ai': 'english-parts',
  'inference-coop': 'english-parts', 'model-oracle-ai': 'english-parts', 'perplexity-agent': 'english-parts',
  'stepping-stone': 'english-parts', 'teapot-router': 'english-parts', 'the-grid-ai': 'english-parts',
  'wafer.ai': 'english-parts',
  // Hoody's own product: "Hoody AI" is the service's own name.
  'hoody-ai': 'own-product',
};

/** The id's parts: its runs of letters and digits. */
export const partsOf = (id: string): string[] => id.toLowerCase().match(/[a-z0-9]+/g) ?? [];

/** The folded copy every match runs on. */
export const fold = (s: string): string => s.normalize('NFKC').toLowerCase();

/** The folded text's tokens: maximal runs of letters and digits. */
export const tokensOf = (s: string): string[] => fold(s).match(/[\p{L}\p{N}]+/gu) ?? [];

const SINGLE = new Set(REFUSED_SINGLE);
const JOINED = new Map(REFUSED_PUNCTUATED.map((id) => [partsOf(id).join(''), id] as const));
const SEQUENCES = REFUSED_PUNCTUATED.map((id) => ({ id, parts: partsOf(id) }));

/** The first refused provider word in the text, or null. */
export function vendorWord(text: string): string | null {
  if (fold(text).includes(ANYWHERE_WORD)) return ANYWHERE_WORD;
  const tokens = tokensOf(text);
  for (const t of tokens) {
    if (SINGLE.has(t)) return t;
    const joined = JOINED.get(t);
    if (joined) return joined;
  }
  for (const { id, parts } of SEQUENCES) {
    for (let i = 0; i + parts.length <= tokens.length; i++) {
      if (parts.every((p, k) => tokens[i + k] === p)) return id;
    }
  }
  return null;
}

/** The rule over one text node: null when it passes, else the `word` refusal at that path. */
export function wordRefusal(text: string, path: string): { code: 'word'; path: string; word: string } | null {
  const w = vendorWord(text);
  return w === null ? null : { code: 'word', path, word: w };
}
