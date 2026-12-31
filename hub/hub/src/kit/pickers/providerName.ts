// A provider's name where the agent's list does not hold it (a link to one the list lacks, a list that was not read).

/** Parts of an id that are written in capitals. */
const CAPITALS: ReadonlySet<string> = new Set(['ai', 'api', 'aws', 'gpu', 'llm', 'ml']);

/** "amazon-bedrock" reads "Amazon Bedrock". Only for an id nobody has a name for: a name from the list is shown as it is. */
export function nameFromId(id: string): string {
  return id.split(/[-_]+/).filter(Boolean).map((part) => (CAPITALS.has(part.toLowerCase()) ? part.toUpperCase() : part.charAt(0).toUpperCase() + part.slice(1))).join(' ');
}
