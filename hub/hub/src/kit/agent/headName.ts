// headName: how an open chat's head names its model, on the web and in the terminal. A plan's model has the name every list gives it
// ("Claude Opus 5.6", core/plan planModelName); any other model has the catalogue's. Never the raw spec of a plan, and never the id of
// Hoody Free, which would show while the catalogue is being read (as kit/pickers/planRows.ts modelName).
import { plan, providers } from '@core';

/** The model chip's name. `label`: the plan's own label of the model, where the host has read it. */
export const headName = (m: { spec: string; label?: string; catalogue: providers.Catalogue | null }, unnamed: string): string =>
  m.spec === providers.FREE ? providers.FREE_NAME : plan.planModelName(m.spec, m.label) || providers.modelNameOf(m.spec, m.catalogue, unnamed);

/** The same where only the reported spec is known (the meta line): any other model by the Hub's one rule for names (core modelNameOf), a name as reported.
 *  `unnamed`: the word for a Hoody AI model whose name is withheld. */
export const metaModelName = (spec: string, unnamed = 'Hoody AI'): string =>
  spec === providers.FREE ? providers.FREE_NAME : plan.planModelName(spec) || (spec.includes('/') ? providers.modelNameOf(spec, null, unnamed) : spec);
