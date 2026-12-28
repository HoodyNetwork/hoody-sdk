// The Hub's real stylelint config for the conformance tests that look at one rule of it. Test-only.
import type { Config } from 'stylelint';

/** This rule reads and parses the whole source tree (scripts/lint/anatomy.cjs), whatever stylesheet is linted. */
const WHOLE_TREE = 'hub/page-anatomy-css';

type StylelintConfig = Config & Required<Pick<Config, 'rules' | 'overrides'>>;

/** The real config with every rule and override in it but the one that scans the whole tree: a test that asks for another
 *  rule's reports would throw that scan's away. The scan has tests of its own (conformance.anatomy.*). */
export async function realConfig(): Promise<StylelintConfig> {
  const all = ((await import('../../../stylelint.config.mjs')) as unknown as { default: StylelintConfig }).default;
  return { ...all, rules: { ...all.rules, [WHOLE_TREE]: null } };
}
