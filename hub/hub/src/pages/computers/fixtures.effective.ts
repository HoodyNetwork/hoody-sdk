// The API's answer of the rules that apply to a computer, made from two sample documents the way the API makes it
// (GET /computers/:id/proxy/permissions/effective): the computer's own groups replace the project's of the same name, rules
// add up per group, an own default wins unless it is `inherit`, and the computer's own switch wins when it is set. Of the
// project's groups neither the name nor the address range is told. Used by the samples and by the tests of Access.
type Raw = Record<string, unknown>;
export interface SampleDoc { groups?: Raw; permissions?: Record<string, Raw>; default?: string; enable_proxy?: boolean; file_version?: number }

/** Both documents as one, nothing left out: what the proxy decides by. */
export function mergedSample(own: SampleDoc | null, project: SampleDoc | null) {
  const permissions: Record<string, Raw> = { ...(project?.permissions ?? {}) };
  for (const [g, cells] of Object.entries(own?.permissions ?? {})) permissions[g] = { ...(permissions[g] ?? {}), ...cells };
  const theirs = project ? (project.default === 'allow' ? 'allow' : 'deny') : 'allow';
  return {
    groups: { ...(project?.groups ?? {}), ...(own?.groups ?? {}) } as Raw,
    permissions,
    default: own && own.default !== 'inherit' ? (own.default === 'allow' ? 'allow' : 'deny') : theirs,
    enable_proxy: own?.enable_proxy ?? project?.enable_proxy ?? true,
  };
}

const defsOf = (g: unknown): Raw[] => (Array.isArray(g) ? g : g ? [g] : []) as Raw[];

/** The answer's `data`. Two groups of the project that read the same are one entry in the API; here they stay two. */
export function effectiveSample(own: SampleDoc | null, project: SampleDoc | null): Raw {
  const m = mergedSample(own, project);
  const names = [...new Set([...Object.keys(m.groups), ...Object.keys(m.permissions)])];
  return {
    default: m.default,
    enable_proxy: m.enable_proxy,
    groups: names.map((name) => {
      const ownGroup = own?.groups?.[name];
      const cells = own?.permissions?.[name];
      const theirs = !ownGroup && !!(project?.groups?.[name] ?? project?.permissions?.[name]);
      const rules = m.permissions[name] ?? {};
      return {
        name: ownGroup || cells ? name : null,
        source: theirs ? 'project' : 'computer',
        methods: defsOf(m.groups[name]).map((d) => (d.type !== 'ip' ? { type: d.type } : !theirs ? { type: 'ip', range: d.range } : { type: 'ip', range_hidden: true, ...(String(d.range).endsWith('/0') ? { everyone: true } : {}) })),
        permissions: rules,
        permissions_from_project: Object.keys(rules).filter((p) => !cells || !(p in cells)),
        in_project: theirs || null,
      };
    }),
    computer_rules: own ? 'in_force' : 'none',
    project_rules: project ? 'in_force' : 'none',
    on_the_way_until: null,
    version: 'sample',
    file_version: own?.file_version ?? 0,
    etag: `file:v${own?.file_version ?? 0}`,
  };
}
