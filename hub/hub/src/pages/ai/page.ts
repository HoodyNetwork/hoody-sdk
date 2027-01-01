// Manifest of the AI tab (PageManifest, src/kit/page.ts). Discovered by glob: nothing
// else registers it. Status 'ready': no hidden pages.
// The tab's routes are in tab.tsx; the models view (view.tsx) is Settings → Models & keys at /ai/models.
import { definePage } from '@kit';
import strings from './strings.en.json';

export default definePage({
  id: 'ai',
  path: '/ai',
  title: 'title',
  art: 'chip',
  description: 'AI: chat with a model and let agents work on your computer. Models & keys: the default model, your connected accounts and API keys, Claude Code, and what AI has cost.',
  nav: { group: 'main', order: 5, icon: 'hoody-ai', label: 'nav' },
  // Settings: the shell's main scrolls (Models & keys and the other settings screens scroll #hub-main); the AI pane
  // (parts/Pane.tsx) stays beside them, sticky and as tall as the page region.
  layout: 'settings',
  // Chats, Agent roles, Automations ... stand above it.
  titleLower: true,
  load: () => import('./tab'),
  searchHide: { load: () => import('./searchHide') },
  searchFind: { load: () => import('./searchFind') },
  status: 'ready',
  sensitive: true,
  needs: { computer: 'required' },
  strings,
  // The command links go to Models & keys.
  commands: [
    { id: 'open', label: 'cmd.open', keywords: ['ai', 'chat', 'chats', 'agent'] },
    // Typed "chats": without it a setting named "Chats and tasks" came first.
    { id: 'chats', label: 'cmd.chats', keywords: ['conversations'] },
    { id: 'newChat', label: 'cmd.newChat', to: '/ai/new', icon: 'plus', keywords: ['chat', 'chats', 'conversation', 'ask', 'agent'] },
    { id: 'newWorkflow', label: 'cmd.newWorkflow', to: '/ai/auto/workflows?win=new-workflow', icon: 'plus' },
    { id: 'newRole', label: 'cmd.newRole', to: '/ai/agents?new=1', icon: 'plus' },
    { id: 'models', label: 'cmd.models', to: '/ai/models', keywords: ['models', 'providers', 'keys'] },
    { id: 'connect', label: 'cmd.connect', to: '/ai/models?connect=new', icon: 'plus', keywords: ['account', 'key', 'provider'] },
    { id: 'openai', label: 'cmd.openai', to: '/ai/models?connect=openai', keywords: ['chatgpt', 'gpt', 'key'] },
    { id: 'anthropic', label: 'cmd.anthropic', to: '/ai/models?connect=anthropic', keywords: ['claude', 'key'] },
    { id: 'google', label: 'cmd.google', to: '/ai/models?connect=google', keywords: ['gemini', 'key'] },
    { id: 'mimo', label: 'cmd.mimo', to: '/ai/models?connect=mimo', keywords: ['xiaomi', 'key'] },
    { id: 'model', label: 'cmd.model', to: '/ai/models?pick=helper', keywords: ['default', 'change', 'switch'] },
    { id: 'claude', label: 'cmd.claude', to: '/ai/models?section=claude', keywords: ['claude code'] },
    { id: 'spending', label: 'cmd.spending', to: '/ai/models?section=spending', keywords: ['cost', 'credit', 'usage'] },
    { id: 'stop', label: 'rules.emergency.title', to: '/ai/rules', keywords: ['stop everything', 'stop all', 'halt', 'stop agents', 'pause agents'] },
    { id: 'roles', label: 'cmd.roles', to: '/ai/agents', keywords: ['agents', 'agent', 'roles'] },
    { id: 'workflows', label: 'cmd.workflows', to: '/ai/auto/workflows', keywords: ['automations'] },
    { id: 'loops', label: 'cmd.loops', to: '/ai/auto/loops', keywords: ['automations'] },
    { id: 'todos', label: 'cmd.todos', to: '/ai/auto/todos', keywords: ['tasks', 'automations'] },
    { id: 'skills', label: 'cmd.skills', to: '/ai/knowledge/skills', keywords: ['knowledge'] },
    { id: 'instructions', label: 'cmd.instructions', to: '/ai/knowledge/instructions', keywords: ['knowledge'] },
    { id: 'memory', label: 'cmd.memory', to: '/ai/knowledge/memory', keywords: ['knowledge'] },
    { id: 'connections', label: 'cmd.connections', to: '/ai/connections', keywords: ['tools'] },
  ],
});
