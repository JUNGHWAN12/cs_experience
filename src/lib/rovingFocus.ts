import { useCallback, useRef, useState, type KeyboardEvent } from 'react';

/** One Tab stop per grid or horizontal row, indexed in row-major order. */
export function useRovingFocus(columns: number, rows = 1) {
  const [active, setActive] = useState(0);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const last = columns * rows - 1;

  const activateFromPointer = useCallback((index: number) => {
    setActive(index);
    // Preserve focus on a brush or another control when drawing from outside.
    const focused = document.activeElement;
    if (focused instanceof HTMLButtonElement && buttons.current.includes(focused)) {
      buttons.current[index]?.focus({ preventScroll: true });
    }
  }, []);

  const buttonProps = (index: number) => ({
    tabIndex: index === Math.min(active, last) ? 0 : -1,
    ref: (button: HTMLButtonElement | null) => {
      buttons.current[index] = button;
    },
    onFocus: () => setActive(index),
    onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.altKey || event.metaKey) return;
      if (event.ctrlKey && event.key !== 'Home' && event.key !== 'End') return;

      const rowStart = index - (index % columns);
      const rowEnd = rowStart + columns - 1;
      let next: number;
      switch (event.key) {
        case 'ArrowLeft':
          next = Math.max(rowStart, index - 1);
          break;
        case 'ArrowRight':
          next = Math.min(rowEnd, index + 1);
          break;
        case 'ArrowUp':
          if (rows === 1) return;
          next = index >= columns ? index - columns : index;
          break;
        case 'ArrowDown':
          if (rows === 1) return;
          next = index + columns <= last ? index + columns : index;
          break;
        case 'Home':
          next = event.ctrlKey ? 0 : rowStart;
          break;
        case 'End':
          next = event.ctrlKey ? last : rowEnd;
          break;
        default:
          return;
      }
      event.preventDefault();
      setActive(next);
      buttons.current[next]?.focus();
    },
  });

  return { buttonProps, activateFromPointer };
}
