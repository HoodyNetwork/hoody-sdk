// PanelGuard: a fault in the AI panel stays in the panel. Without it the nearest boundary is the whole frame's (shell/shellBoundary.tsx), and
// one file of the panel that a new build took away left a bare page. The page beside it, the menu and the top bar stay as they are.
import { Component, type ReactNode } from 'react';
import { Button, ErrorState, useStrings } from '@kit';
import strings from './guard.strings.en.json';
import s from './PanelGuard.module.css';

interface Props {
  /** Before the panel is drawn again: what failed to load is asked for anew. */
  onRetry: () => void;
  onClose: () => void;
  children: ReactNode;
}

export class PanelGuard extends Component<Props, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } { return { failed: true }; }
  override componentDidCatch(error: unknown): void {
    if (import.meta.env.MODE !== 'test') console.error('hub: the AI panel failed', error);
  }
  private readonly again = (): void => { this.props.onRetry(); this.setState({ failed: false }); };
  override render(): ReactNode {
    return this.state.failed ? <Failed onRetry={this.again} onClose={this.props.onClose} /> : this.props.children;
  }
}

function Failed({ onRetry, onClose }: { onRetry: () => void; onClose: () => void }) {
  const t = useStrings(strings);
  return (
    <div className={s.failed} data-panel-failed="">
      <ErrorState size="sm" title={t('title')} body={t('body')} onRetry={onRetry} secondary={<Button variant="ghost" onPress={onClose}>{t('close')}</Button>} />
    </div>
  );
}
