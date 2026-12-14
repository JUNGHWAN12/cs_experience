import { useId, useRef, type KeyboardEvent } from 'react';

export function useLabTabs<Id extends string>(
  tabs: readonly { id: Id }[],
  active: Id,
  select: (id: Id) => void,
) {
  const baseId = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function tabProps(index: number) {
    const { id } = tabs[index];
    return {
      id: `${baseId}-tab-${id}`,
      role: 'tab',
      'aria-selected': active === id,
      'aria-controls': `${baseId}-panel-${id}`,
      tabIndex: active === id ? 0 : -1,
      ref: (element: HTMLButtonElement | null) => {
        refs.current[index] = element;
      },
      onClick: () => select(id),
      onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
        let next: number;
        switch (event.key) {
          case 'ArrowRight':
            next = (index + 1) % tabs.length;
            break;
          case 'ArrowLeft':
            next = (index + tabs.length - 1) % tabs.length;
            break;
          case 'Home':
            next = 0;
            break;
          case 'End':
            next = tabs.length - 1;
            break;
          default:
            return;
        }
        event.preventDefault();
        select(tabs[next].id);
        refs.current[next]?.focus();
      },
    };
  }

  function panelProps(id: Id) {
    return {
      id: `${baseId}-panel-${id}`,
      role: 'tabpanel',
      'aria-labelledby': `${baseId}-tab-${id}`,
      hidden: active !== id,
      tabIndex: 0,
    };
  }

  return { tabProps, panelProps };
}
