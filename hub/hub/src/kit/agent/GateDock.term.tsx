// GateDock in a terminal: a question stands in the conversation there, so the frame is only what it holds.
import type { GateDockProps } from './GateDock';
export type { GateDockProps };

export function GateDock({ children }: GateDockProps) { return <>{children}</>; }
