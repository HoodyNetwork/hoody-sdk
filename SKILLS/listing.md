# Index of `/SKILLS/`

Hoody agent-skill bundle. Sizes are approximate token counts — an agent choosing what to read should note that the FULL variants are an order of magnitude larger than the basic ones.

## Install

install the skill:

```
npx skills add https://hoody.com/SKILLS/SKILL.md
```

or, an offline copy of every file:

```
curl -O https://hoody.com/SKILLS/HOODY_SKILLS.zip
```

## Start here

- [`SKILL.md`](SKILL.md) — mode-blend skill (chooser + SDK/HTTP/CLI side-by-side) · ~16,840 tokens
- [`SKILL.lite.md`](SKILL.lite.md) — compact tier-0 skill (always-loaded by agents) · ~5,726 tokens
- [`ONBOARDING.md`](ONBOARDING.md) — guided onboarding skill (agent-directed) · ~10,322 tokens

## One surface, in depth

- [`SKILL-HTTP.md`](SKILL-HTTP.md) — HTTP skill (basic) · ~27,692 tokens
- [`SKILL-HTTP-FULL.md`](SKILL-HTTP-FULL.md) — HTTP skill (FULL: basic + all 21 namespaces) · ~450,900 tokens
- [`SKILL-SDK.md`](SKILL-SDK.md) — SDK skill (basic) · ~32,729 tokens
- [`SKILL-SDK-FULL.md`](SKILL-SDK-FULL.md) — SDK skill (FULL: basic + all 21 namespaces) · ~522,558 tokens
- [`SKILL-CLI.md`](SKILL-CLI.md) — CLI skill (basic) · ~28,944 tokens
- [`SKILL-CLI-FULL.md`](SKILL-CLI-FULL.md) — CLI skill (FULL: basic + all 21 namespaces) · ~279,308 tokens

## Per-namespace reference

- [`SKILL-HTTP/`](SKILL-HTTP/) — HTTP skill, one file per namespace · 21 files
- [`SKILL-SDK/`](SKILL-SDK/) — SDK skill, one file per namespace · 21 files
- [`SKILL-CLI/`](SKILL-CLI/) — CLI skill, one file per namespace · 21 files

## Routing manifest

- [`INDEX.md`](INDEX.md) — routing manifest (full INDEX with routing-hints appendix, on-demand) · ~10,667 tokens

## Whole bundle

- [`HOODY_SKILLS.zip`](HOODY_SKILLS.zip) — every file above, one download — for offline use or grepping the corpus
