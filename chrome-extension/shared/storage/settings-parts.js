import {
  DEFAULT_SETTINGS,
  DEFAULT_PROVIDER_CONFIG,
  EMPTY_API_KEYS,
} from '../constants.js';

/**
 * Settings are stored in two parts: the API keys on this device, since they
 * are secrets, and everything else in sync (storage.adr-4). Callers see one
 * settings object; these put the parts together and take them apart.
 */

/**
 * The two parts as one settings object, with a default for anything unset —
 * including the slots of a provider added since the settings were saved.
 */
export function joinSettings(synced, apiKeys) {
  const settings = { ...DEFAULT_SETTINGS, ...synced };
  return {
    ...settings,
    apiKeys: { ...EMPTY_API_KEYS, ...apiKeys },
    providerConfig: {
      ...structuredClone(DEFAULT_PROVIDER_CONFIG),
      ...settings.providerConfig,
    },
  };
}

/** Settings split into the keys, for this device, and the rest, for sync. */
export function splitSettings({ apiKeys, ...shared }) {
  return { apiKeys: { ...apiKeys }, shared };
}
