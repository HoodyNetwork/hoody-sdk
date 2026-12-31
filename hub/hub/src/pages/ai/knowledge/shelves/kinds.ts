/** The three screens of Knowledge, in the order the menu and the shelves show them. */
export const KNOWLEDGE_KINDS = ['skills', 'instructions', 'memory'] as const;
export type KnowledgeKind = (typeof KNOWLEDGE_KINDS)[number];
