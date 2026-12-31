import { Children, isValidElement, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { SecretField, SecretInput } from './Secret';

interface Field {
  children?: ReactNode;
  errorMessage?: ReactNode;
  isInvalid?: boolean;
  'aria-invalid'?: boolean | string;
  error?: unknown;
  selectedKeys?: unknown;
  dirty?: boolean;
  changed?: boolean;
  type?: string;
  value?: unknown;
  isSelected?: boolean;
  selectedKey?: unknown;
  checked?: boolean;
}

// Inspect controlled fields even when the disclosure has not mounted its panel.
// Never retain a password or serialise a field to compare it.
function fieldState(children: ReactNode) {
  const values: unknown[] = [];
  let reveal = false;
  function visit(nodes: ReactNode) {
    Children.forEach(nodes, node => {
      if (!isValidElement<Field>(node)) return;
      const p = node.props;
      if (p.errorMessage || p.error || p.isInvalid || p['aria-invalid'] === true || p['aria-invalid'] === 'true' ||
          p.dirty === true || p.changed === true) reveal = true;
      if (p.type !== 'password' && node.type !== SecretInput && node.type !== SecretField) {
        for (const key of ['value', 'isSelected', 'selectedKey', 'selectedKeys', 'checked'] as const) {
          if (!(key in p)) continue;
          const value = p[key];
          if (Array.isArray(value) || value instanceof Set) values.push(...value);
          else if (typeof value !== 'object' || value === null) values.push(value);
        }
      }
      if (p.children && typeof p.children !== 'function') visit(p.children);
    });
  }
  visit(children);
  return { values, reveal };
}

export function useSettingsFold(children: ReactNode, startOpen = false) {
  const [open, setOpen] = useState(startOpen);
  const previous = useRef<unknown[] | null>(null);
  const { values, reveal } = useMemo(() => fieldState(children), [children]);
  useLayoutEffect(() => {
    const last = previous.current;
    previous.current = values;
    if (reveal || (last && (last.length !== values.length || values.some((v, i) => !Object.is(last[i], v))))) setOpen(true);
  }, [reveal, values]);
  return { open, setOpen };
}
