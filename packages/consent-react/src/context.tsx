'use client';

import {
  createContext,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode,
} from 'react';
import type { PrivionConsent, ConsentState, PrivionConsentConfig } from '@privion-consent/core';
import { mergeI18n, type ConsentI18n } from './i18n.js';
import { createConsentStore, type ConsentStore } from './store.js';

interface ConsentContextValue {
  consent: PrivionConsent;
  state: ConsentState;
  i18n: ConsentI18n;
  /**
   * `false` on the server and during hydration, while `state` holds the
   * config defaults (or `initialState`). `true` once `state` reflects the
   * visitor's stored consent. Wait for it before showing a banner.
   */
  hydrated: boolean;
  /** Whether the provider was given `initialState`. */
  hasInitialState: boolean;
}

const ConsentContext = createContext<{ store: ConsentStore; i18n: ConsentI18n } | null>(null);

export interface ConsentProviderProps {
  config: PrivionConsentConfig;
  children: ReactNode;
  /**
   * State to render on the server and during hydration, e.g. parsed from
   * the request's consent cookie. The stored state takes over afterwards.
   */
  initialState?: ConsentState;
  /**
   * UI strings for the bundled components (and any host-built UIs that
   * call `useConsentI18n()`). Pass a full locale (`deLocale`, …) or a
   * partial override; missing keys fall back to the English defaults.
   */
  i18n?: Partial<ConsentI18n>;
}

/**
 * ConsentProvider - Provides consent context to React components.
 *
 * Safe to render on the server. `config` and `initialState` are read once,
 * when the provider mounts.
 */
export function ConsentProvider({
  config,
  children,
  initialState,
  i18n,
}: ConsentProviderProps): ReactElement {
  const [store] = useState(() => createConsentStore(config, initialState));

  return (
    <ConsentContext.Provider value={{ store, i18n: mergeI18n(i18n) }}>
      {children}
    </ConsentContext.Provider>
  );
}

/**
 * useConsent - Hook to access consent instance and state.
 *
 * Render from `state`, not `consent.getState()`: the latter already reads
 * storage during hydration and would not match the server's HTML.
 */
export function useConsent(): ConsentContextValue {
  const context = useContext(ConsentContext);
  if (!context) {
    throw new Error('useConsent must be used within a ConsentProvider');
  }
  const { store, i18n } = context;
  // Subscribing per consumer (not once in the provider) means a Suspense
  // boundary that hydrates late still starts from the server snapshot.
  const { state, hydrated } = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );

  return useMemo(
    () => ({
      consent: store.consent,
      state,
      i18n,
      hydrated,
      hasInitialState: store.hasInitialState,
    }),
    [store, state, i18n, hydrated],
  );
}

/**
 * useConsentI18n — read the resolved UI string table.
 *
 * Returns the same `ConsentI18n` object the bundled components consume,
 * so host-built banners/preferences UIs can share the lexicon without
 * duplicating it.
 */
export function useConsentI18n(): ConsentI18n {
  const context = useContext(ConsentContext);
  if (!context) {
    throw new Error('useConsent must be used within a ConsentProvider');
  }
  return context.i18n;
}
