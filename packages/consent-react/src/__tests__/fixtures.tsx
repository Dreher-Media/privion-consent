import type { ReactElement } from 'react';
import type { ConsentState, PrivionConsentConfig } from '@privion-consent/core';
import { ConsentBanner, ConsentPreferences } from '../components.js';
import { ConsentProvider, useConsent } from '../context.js';
import { useConsentCategory } from '../hooks.js';

export const config: PrivionConsentConfig = {
  version: 1,
  storage: { type: 'localStorage' },
  categories: [
    { id: 'necessary', label: 'Necessary', required: true },
    { id: 'analytics', label: 'Analytics', defaultStatus: 'denied' },
  ],
};

export const decided: ConsentState = {
  categories: { necessary: 'granted', analytics: 'granted' },
  updatedAt: new Date().toISOString(),
  version: 1,
  source: 'banner',
  userDecided: true,
};

export function Probe(): ReactElement {
  const { state, hydrated, consent } = useConsent();
  const { status } = useConsentCategory('analytics');
  return (
    <output>
      {`analytics=${status} decided=${state.userDecided} hydrated=${hydrated} `}
      {`updatedAt=${hydrated ? 'client' : state.updatedAt} `}
      {`categories=${consent.getConfig().categories.length}`}
    </output>
  );
}

export function App({ initialState }: { initialState?: ConsentState }): ReactElement {
  return (
    <ConsentProvider config={config} {...(initialState ? { initialState } : {})}>
      <Probe />
      <ConsentBanner />
      <ConsentPreferences />
    </ConsentProvider>
  );
}
