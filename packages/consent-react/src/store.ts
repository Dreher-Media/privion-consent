import { createPrivionConsent } from '@privion-consent/core';
import type {
  ConsentEvent,
  ConsentState,
  ConsentStorageAdapter,
  PrivionConsent,
  PrivionConsentConfig,
} from '@privion-consent/core';

export interface ConsentSnapshot {
  state: ConsentState;
  /** `false` on the server and during hydration. */
  hydrated: boolean;
}

export interface ConsentStore {
  consent: PrivionConsent;
  subscribe: (onChange: () => void) => () => void;
  getSnapshot: () => ConsentSnapshot;
  getServerSnapshot: () => ConsentSnapshot;
  hasInitialState: boolean;
}

const EVENTS: ConsentEvent[] = ['ready', 'update', 'accept_all', 'reject_all', 'reset'];

const NO_STORAGE: ConsentStorageAdapter = {
  load: () => null,
  save: () => {},
  clear: () => {},
};

/**
 * An engine that holds the config's default state and touches nothing:
 * no storage, no Google Consent Mode, no backend sync.
 */
function createInertEngine(config: PrivionConsentConfig): PrivionConsent {
  const inert: PrivionConsentConfig = { ...config, storage: NO_STORAGE };
  delete inert.googleConsentMode;
  delete inert.backendSync;
  const engine = createPrivionConsent(inert);
  // Render code reading the config must see the same one as on the client.
  engine.getConfig = () => ({ ...config });
  return engine;
}

/**
 * Adapts the engine to `useSyncExternalStore`.
 *
 * On the server `consent` is an inert engine. In the browser it is the real
 * one, created right away so children can use it from their first effect;
 * its state is only rendered once hydration is done, because React renders
 * the server snapshot until then.
 */
export function createConsentStore(
  config: PrivionConsentConfig,
  initialState: ConsentState | undefined,
): ConsentStore {
  const inert = createInertEngine(config);
  const consent = typeof window === 'undefined' ? inert : createPrivionConsent(config);

  const serverSnapshot: ConsentSnapshot = {
    // The epoch keeps `updatedAt` identical on server and client.
    state: initialState ?? { ...inert.getState(), updatedAt: new Date(0).toISOString() },
    hydrated: false,
  };

  let key: string | undefined;
  let snapshot: ConsentSnapshot;

  return {
    consent,
    hasInitialState: initialState !== undefined,
    subscribe(onChange) {
      const unsubscribe = EVENTS.map((event) => consent.on(event, () => onChange()));
      return () => unsubscribe.forEach((off) => off());
    },
    // Reads the engine on every call, so a change made before anything
    // subscribed is never missed. The object only changes with the state.
    getSnapshot() {
      const state = consent.getState();
      const nextKey = JSON.stringify(state);
      if (nextKey !== key) {
        key = nextKey;
        snapshot = { state, hydrated: true };
      }
      return snapshot;
    },
    getServerSnapshot: () => serverSnapshot,
  };
}
