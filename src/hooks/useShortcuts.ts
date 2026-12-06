import { useEffect, useRef } from 'react';

export type ShortcutKey = 'n' | 't' | ' ' | 'Escape' | 'Enter';
export type ShortcutMap = Partial<Record<ShortcutKey, () => void>>;

function isTextTarget(target: EventTarget | null): target is HTMLElement {
  if (!(target instanceof HTMLElement)) return false;
  if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return true;
  // jsdom does not implement isContentEditable, so check the attribute as well.
  return (
    target.isContentEditable ||
    target.closest('[contenteditable]:not([contenteditable="false"])') !== null
  );
}

// Enter/Space on these natively activate them; the global shortcut must stay out of the way.
function isActivatable(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    target.closest('button, a, select, summary, [role="button"]') !== null
  );
}

export function useShortcuts(map: ShortcutMap, enabled: boolean): void {
  const mapRef = useRef(map);

  useEffect(() => {
    mapRef.current = map;
  });

  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;

      const inText = isTextTarget(event.target);

      if (event.key === 'Escape') {
        if (inText) {
          (event.target as HTMLElement).blur();
          return;
        }
        mapRef.current.Escape?.();
        return;
      }

      if (inText) return;

      if ((event.key === ' ' || event.key === 'Enter') && isActivatable(event.target)) return;

      if (event.key === ' ') {
        event.preventDefault();
        mapRef.current[' ']?.();
        return;
      }

      if (event.key === 'Enter') {
        mapRef.current.Enter?.();
        return;
      }

      const key = event.key.toLowerCase();
      // Keep the letter from being typed into the input the handler just focused.
      if (key === 'n' && mapRef.current.n) {
        event.preventDefault();
        mapRef.current.n();
      } else if (key === 't' && mapRef.current.t) {
        event.preventDefault();
        mapRef.current.t();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}
