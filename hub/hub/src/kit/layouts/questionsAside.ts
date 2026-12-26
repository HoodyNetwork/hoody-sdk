// What stands at the end of an open "Questions" row, on every page alike: the shell provides it here (shell/QuestionsAside.tsx),
// the way it provides the Rename realms opener, and Faq draws it. Null: nothing stands there (no shell around the page).
import { createContext, type ReactNode } from 'react';

export const QuestionsAsideContext = createContext<ReactNode>(null);
