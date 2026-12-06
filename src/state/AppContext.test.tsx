import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AppProvider, useApp } from './AppContext';

function Probe() {
  const { state } = useApp();
  return <div>view:{state.view}</div>;
}

describe('AppProvider', () => {
  beforeEach(() => localStorage.clear());

  it('renders children and persists data', () => {
    render(
      <AppProvider>
        <Probe />
      </AppProvider>,
    );
    expect(screen.getByText('view:start')).toBeTruthy();
    expect(localStorage.length).toBeGreaterThan(0);
  });
});
