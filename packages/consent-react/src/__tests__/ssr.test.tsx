// @vitest-environment node
// No window, document or localStorage: what a server render really sees.
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { App, decided } from './fixtures.js';

describe('server rendering', () => {
  it('renders hooks and components with the default state', () => {
    expect(typeof window).toBe('undefined');

    const html = renderToString(<App />);

    expect(html).toContain('analytics=denied decided=false hydrated=false');
    expect(html).toContain('updatedAt=1970-01-01T00:00:00.000Z');
    expect(html).toContain('categories=2');
    expect(html).toContain('data-privion-preferences');
    // The visitor's decision is unknown, so no banner.
    expect(html).not.toContain('data-privion-banner');
  });

  it('renders from initialState when given one', () => {
    expect(renderToString(<App initialState={decided} />)).toContain(
      'analytics=granted decided=true hydrated=false',
    );
  });

  it('renders the banner when initialState says the visitor is undecided', () => {
    const html = renderToString(<App initialState={{ ...decided, userDecided: false }} />);

    expect(html).toContain('data-privion-banner');
  });
});
