import { describe, it, expect, vi, afterEach } from 'vitest';
import { StrictMode, Suspense, useEffect, type ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot, type Root } from 'react-dom/client';
import { act } from '@testing-library/react';
import { ConsentProvider, useConsent } from '../context.js';
import { App, Probe, config, decided } from './fixtures.js';

let root: Root | undefined;

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

/**
 * Server-render with empty storage, then hydrate with a stored decision.
 * Returns everything React complained about.
 */
async function hydrate(ui: ReactElement) {
  const container = document.body.appendChild(document.createElement('div'));
  // jsdom has a window, so fake the server: the provider must not read storage.
  vi.stubGlobal('window', undefined);
  container.innerHTML = renderToString(ui);
  vi.unstubAllGlobals();
  const serverHtml = container.innerHTML;

  localStorage.setItem('privion-consent', JSON.stringify(decided));
  const errors = vi.spyOn(console, 'error');
  const recoverable = vi.fn();

  await act(async () => {
    root = hydrateRoot(container, ui, { onRecoverableError: recoverable });
  });

  return { container, serverHtml, problems: [...errors.mock.calls, ...recoverable.mock.calls] };
}

describe('hydration with a stored decision', () => {
  it('matches the server HTML, then applies the stored state', async () => {
    const { container, serverHtml, problems } = await hydrate(<App />);

    expect(serverHtml).toContain('analytics=denied');
    expect(problems).toEqual([]);
    expect(container.textContent).toContain('analytics=granted decided=true hydrated=true');
    expect(container.querySelector('[data-privion-banner]')).toBeNull();
  });

  it('hides a server-rendered banner once the stored decision is applied', async () => {
    const { container, serverHtml, problems } = await hydrate(
      <App initialState={{ ...decided, userDecided: false }} />,
    );

    expect(serverHtml).toContain('data-privion-banner');
    expect(problems).toEqual([]);
    expect(container.querySelector('[data-privion-banner]')).toBeNull();
  });

  it('works in StrictMode and across a Suspense boundary', async () => {
    const { container, problems } = await hydrate(
      <StrictMode>
        <ConsentProvider config={config}>
          <Suspense fallback={null}>
            <Probe />
          </Suspense>
        </ConsentProvider>
      </StrictMode>,
    );

    expect(problems).toEqual([]);
    expect(container.textContent).toContain('analytics=granted decided=true hydrated=true');
  });

  it('does not miss a change made in a child effect', async () => {
    function Revoke() {
      const { consent } = useConsent();
      useEffect(() => consent.setCategory('analytics', 'denied'), [consent]);
      return null;
    }

    const { container, problems } = await hydrate(
      <ConsentProvider config={config}>
        <Revoke />
        <Probe />
      </ConsentProvider>,
    );

    expect(problems).toEqual([]);
    expect(container.textContent).toContain('analytics=denied decided=true hydrated=true');
  });
});

describe('Google Consent Mode', () => {
  it('sends only the default command to an undecided visitor', async () => {
    const gtag = vi.fn();
    window.gtag = gtag;
    const container = document.body.appendChild(document.createElement('div'));
    const { createRoot } = await import('react-dom/client');

    await act(async () => {
      root = createRoot(container);
      root.render(
        <ConsentProvider config={{ ...config, googleConsentMode: { mode: 'advanced' } }}>
          <Probe />
        </ConsentProvider>,
      );
    });

    expect(gtag.mock.calls.map((call) => call[1])).toEqual(['default']);
    delete window.gtag;
  });
});
