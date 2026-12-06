import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useShortcuts } from './useShortcuts';

type Map = Parameters<typeof useShortcuts>[0];

function Probe({ map, enabled = true }: { map: Map; enabled?: boolean }) {
  useShortcuts(map, enabled);
  return (
    <div>
      <input aria-label="field" />
      <textarea aria-label="notes" />
      <div contentEditable suppressContentEditableWarning aria-label="editable">
        text
      </div>
    </div>
  );
}

describe('useShortcuts', () => {
  it('fires n handler on N key', () => {
    const onN = vi.fn();
    render(<Probe map={{ n: onN }} />);
    fireEvent.keyDown(window, { key: 'n' });
    fireEvent.keyDown(window, { key: 'N' });
    expect(onN).toHaveBeenCalledTimes(2);
  });

  it('does not fire n or space while typing in an input', () => {
    const onN = vi.fn();
    const onSpace = vi.fn();
    const onEnter = vi.fn();
    render(<Probe map={{ n: onN, ' ': onSpace, Enter: onEnter }} />);
    const input = screen.getByLabelText('field');
    input.focus();
    fireEvent.keyDown(input, { key: 'n' });
    fireEvent.keyDown(input, { key: ' ' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onN).not.toHaveBeenCalled();
    expect(onSpace).not.toHaveBeenCalled();
    expect(onEnter).not.toHaveBeenCalled();
  });

  it('ignores keys inside textarea and contenteditable', () => {
    const onN = vi.fn();
    render(<Probe map={{ n: onN }} />);
    fireEvent.keyDown(screen.getByLabelText('notes'), { key: 'n' });
    fireEvent.keyDown(screen.getByLabelText('editable'), { key: 'n' });
    expect(onN).not.toHaveBeenCalled();
  });

  it('blurs the focused input on Escape without calling the Escape handler', () => {
    const onEscape = vi.fn();
    render(<Probe map={{ Escape: onEscape }} />);
    const input = screen.getByLabelText('field');
    input.focus();
    expect(document.activeElement).toBe(input);
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(document.activeElement).not.toBe(input);
    expect(onEscape).not.toHaveBeenCalled();
  });

  it('calls the Escape handler when not typing', () => {
    const onEscape = vi.fn();
    render(<Probe map={{ Escape: onEscape }} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onEscape).toHaveBeenCalledTimes(1);
  });

  it('calls preventDefault for Space outside text inputs', () => {
    const onSpace = vi.fn();
    render(<Probe map={{ ' ': onSpace }} />);
    const notPrevented = fireEvent.keyDown(window, { key: ' ' });
    expect(onSpace).toHaveBeenCalledTimes(1);
    expect(notPrevented).toBe(false);
  });

  it('does nothing when disabled', () => {
    const onN = vi.fn();
    const onEscape = vi.fn();
    render(<Probe map={{ n: onN, Escape: onEscape }} enabled={false} />);
    fireEvent.keyDown(window, { key: 'n' });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onN).not.toHaveBeenCalled();
    expect(onEscape).not.toHaveBeenCalled();
  });

  it('ignores ctrl, meta, alt modifiers and key repeat', () => {
    const onN = vi.fn();
    render(<Probe map={{ n: onN }} />);
    fireEvent.keyDown(window, { key: 'n', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'n', metaKey: true });
    fireEvent.keyDown(window, { key: 'n', altKey: true });
    fireEvent.keyDown(window, { key: 'n', repeat: true });
    expect(onN).not.toHaveBeenCalled();
  });

  it('calls the latest handler after a re-render with new functions', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<Probe map={{ n: first }} />);
    rerender(<Probe map={{ n: second }} />);
    fireEvent.keyDown(window, { key: 'n' });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
