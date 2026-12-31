// A part of a chat that is drawn but not on the screen (the closed panel beside the talk): it keeps what it last showed, and is
// brought up to date in the render that shows it. Without this it is drawn again with every piece of an answer.
import { Component, type ReactNode } from 'react';

interface HeldProps {
  /** On the screen, or about to be. */
  shown: boolean;
  /** What it belongs to (the chat): another one is drawn at once, shown or not. */
  of: string;
  children: ReactNode;
}

export class Held extends Component<HeldProps> {
  override shouldComponentUpdate(next: HeldProps): boolean {
    return next.shown || this.props.shown || next.of !== this.props.of;
  }

  override render(): ReactNode {
    return this.props.children;
  }
}
