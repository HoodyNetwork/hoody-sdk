// The pinned English-word verdicts for the designer's provider-word census (words.census.test.ts).
//
// Source: the hunspell en_US dictionary (SCOWL-derived word list; SCOWL and hunspell-en-us are distributed under
// permissive licences: the SCOWL copyright notice permits use, copying, modification and distribution). File used:
// /usr/share/hunspell/en_US.dic, sha256 829a043cf078d1e80e886289a13823454977f442a239a859d2133ea61944aa60, 860381 bytes.
//
// Filter: the dictionary's all-lowercase, letters-only stems (proper nouns such as "Venice" or "Nvidia" are NOT English
// words here), checked against every candidate the census looks up: each provider id with no punctuation, and for each
// punctuated id its joined form and its parts. Every candidate is in exactly one of the two lists, so a new provider id
// the lists do not cover fails the census until this file is regenerated against the same dictionary.
//
// Also English (hunspell carries them only through affixes, not as stems): "hyper", "unrestricted".
export const EN_SOURCE_SHA256 = '829a043cf078d1e80e886289a13823454977f442a239a859d2133ea61944aa60';

export const ENGLISH: readonly string[] = [
  'abacus', 'above', 'adaption', 'agent', 'ai', 'ambient', 'anthropic', 'bedrock', 'bee', 'boundless', 'cline', 'cloud',
  'code', 'cohere', 'concentrate', 'confidential', 'coop', 'echo', 'frequency', 'global', 'go', 'google', 'grid', 'hopper',
  'hubris', 'hyper', 'inception', 'infer', 'inference', 'jalapeno', 'kilo', 'kimchi', 'liquid', 'lyceum', 'mallard', 'meta',
  'mistral', 'modal', 'model', 'modular', 'morph', 'net', 'nova', 'oracle', 'pass', 'perplexity', 'phase', 'pioneer', 'plan',
  'poolside', 'prime', 'reflection', 'router', 'run', 'step', 'steppingstone', 'stone', 'subconscious', 'subscription', 'synthetic',
  'teapot', 'the', 'tinfoil', 'token', 'unbiased', 'unrestricted', 'upstage', 'wafer', 'wallaby', 'wally', 'watt',
];

export const NOT_ENGLISH: readonly string[] = [
  '302ai', 'abliteratedllm', 'abliteration', 'abliterationai', 'adzuki', 'agentrouter', 'agnes', 'aiand', 'aigrow', 'aihubmix',
  'aimlapi', 'ainetcafe', 'aipg', 'airouter', 'aistupidlevel', 'aixy', 'aki', 'akiio', 'alibaba', 'alibabacn',
  'alibabacodingplan', 'alibabacodingplancn', 'alibabatokenplan', 'alibabatokenplancn', 'amd', 'amdtokenlab', 'ams',
  'anonrouter', 'anyapi', 'apiko', 'arcee', 'augure', 'auriko', 'autarcho', 'bailing', 'baseten', 'berget', 'blueclaw',
  'bothub', 'bumo', 'byteplus', 'cedarllm', 'cerebras', 'cheapaimodel', 'cheapest', 'cheapesttoken', 'cheapllm', 'chutes',
  'claudinio', 'clinepass', 'cloudcode', 'cloudferro', 'cloudferrosherlock', 'cn', 'coding', 'commandcode', 'confidentialai',
  'coralbricks', 'coralbrickssubscription', 'cortecs', 'crossmodel', 'crusoe', 'daoxe', 'deepinfra', 'deepseek', 'digitalocean',
  'dinference', 'dothoosh', 'doubleword', 'drun', 'ebcloud', 'edenai', 'empiriolabs', 'engy', 'entrim', 'eu', 'evroc', 'ezkielyna', 'fastrouter',
  'fiftyx', 'fireworks', 'fireworksai', 'fortytwo', 'freemodel', 'friendli', 'frogbot', 'gg', 'gisoo', 'gmicloud', 'gnani',
  'gpt', 'graphn', 'greenpt', 'groq', 'helicone', 'hetzner', 'hoody', 'hoodyai', 'hostinger', 'hostingerrouter', 'hpc',
  'hpcai', 'huawei', 'huaweimaas', 'huggingface', 'humain', 'impossibl', 'inceptron', 'inco', 'inferall', 'inferenceapis',
  'inferencecoop', 'inferris', 'infersia', 'inferx', 'intl', 'io', 'ionet', 'isoquant', 'iteracompute', 'jiekou', 'joingonka',
  'jzstoken', 'keln', 'kenari', 'kimi', 'kimicodeplancn', 'kimicodeplanglobal', 'kitani', 'klavo', 'klokintegration',
  'korouter', 'kosmik', 'kuae', 'kuaecloudcodingplan', 'kunavo', 'lithosai', 'llmgateway', 'llmgatewayproviders', 'llmtr',
  'logits', 'longcat', 'lowrouter', 'lucidquery', 'maas', 'meganova', 'melious', 'meragpt', 'mimo', 'minimax', 'minimaxcn',
  'minimaxcncodingplan', 'minimaxcodingplan', 'mixlayer', 'moark', 'modelis', 'modeloracleai', 'modelscope', 'moneo',
  'moonshotai', 'moonshotaicn', 'munito', 'munitoeu', 'nan', 'nano', 'nanogpt', 'nearai', 'nebius', 'neosmith', 'neuralwatt',
  'nodecode', 'nokeep', 'novita', 'novitaai', 'nvidia', 'oathbreaker', 'obscurify', 'oci', 'ofox', 'ollama', 'ollamacloud',
  'openai', 'opencode', 'opencodego', 'openreason', 'openrouter', 'opper', 'orcarouter', 'outerlabs', 'ovhcloud',
  'paraloncloud', 'pareto', 'pendra', 'perplexityagent', 'phala', 'poe', 'powerspring', 'primalabs', 'providers',
  'proxystacks', 'qihang', 'qihangai', 'qiniu', 'qiniuai', 'rayline', 'refuseless', 'regolo', 'regoloai', 'requesty', 'respan',
  'routing', 'routingrun', 'ruapi', 'runcrate', 'runinfra', 'sagg', 'sakana', 'sambanova', 'sandbase', 'sarvam', 'saygm',
  'scaleway', 'scnet', 'scnettokenplan', 'scx', 'scxai', 'sensenova', 'sgp', 'sherlock', 'siliconflow', 'siliconflowcn',
  'sokkan', 'sparrowcodes', 'stackit', 'standardcompute', 'steadyrouter', 'stepfun', 'stepfunai', 'stepfunaistepplan',
  'stepfunstepplan', 'stepping', 'submodel', 'subq', 'superbot', 'superbotgg', 'synthorai', 'teamorouter', 'teapotrouter',
  'tencent', 'tencentcodingplan', 'tencenttokenhub', 'tencenttokenplan', 'tencenttokenplanintl', 'tensorx', 'tenstorrent',
  'thegridai', 'therouter', 'thinkingmachines', 'toapis', 'togetherai', 'tokengo', 'tokenharbor', 'tokenhub', 'tokenify',
  'tokenlab', 'tokenrouter', 'tokenwatt', 'trustedrouter', 'trustedtokens', 'typesafe', 'umans', 'umansai', 'umansaicodingplan',
  'uncensuredai', 'unorouter', 'uplinkswitch', 'vancine', 'venice', 'vercel', 'verda', 'vispark', 'vivgrid', 'volcengine',
  'volcenginecodingplan', 'vultr', 'waferai', 'wandb', 'xai', 'xiaomi', 'xiaomitokenplanams', 'xiaomitokenplancn',
  'xiaomitokenplansgp', 'xpersona', 'xxapi', 'zai', 'zaicodingplan', 'zeldoc', 'zenifra', 'zenmux', 'zerogpu', 'zhipuai',
  'zhipuaicodingplan', 'zro',
];

/** Provider ids that are capitalised place or person names in the same dictionary (en_US.dic stems "Agnes/M", "Crusoe/M",
 *  "Pareto/M", "Venice/M"): a theme may be called "Venice" without naming a provider. They are in NOT_ENGLISH above
 *  (not lowercase stems) and are exempted by name (reason common-name). */
export const PROPER_NOUNS: readonly string[] = ['agnes', 'crusoe', 'pareto', 'venice'];
