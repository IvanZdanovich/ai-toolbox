import {
  DEFAULT_SETTINGS,
  DEFAULT_PROVIDER_CONFIG,
  EMPTY_API_KEYS,
} from '../constants.js';
import {
  LEGACY_PROVIDER_ALIASES,
  PROVIDERS,
  normalizeProviderId,
} from '../ai/providers.js';

/**
 * Settings as stored, filled in with defaults and brought forward from older
 * versions' shapes. `migrated` says whether the stored copy is out of date and
 * should be written back.
 */
export function migrateSettings(settings) {
  const mergedSettings = { ...DEFAULT_SETTINGS, ...settings };
  let migrated = false;

  // Migrate old apiKey field to new apiKeys structure
  if (settings && settings.apiKey && settings.provider && !settings.apiKeys) {
    // Old format: single apiKey field
    // Migrate to new format: apiKeys object
    mergedSettings.apiKeys = { ...EMPTY_API_KEYS };
    mergedSettings.apiKeys[settings.provider] = settings.apiKey;
    migrated = true;
    console.log(`Migrated API key for provider: ${settings.provider}`);
  }

  // Ensure every known provider has a slot, including ones added by an update.
  mergedSettings.apiKeys = { ...EMPTY_API_KEYS, ...mergedSettings.apiKeys };
  mergedSettings.providerConfig = {
    ...structuredClone(DEFAULT_PROVIDER_CONFIG),
    ...mergedSettings.providerConfig,
  };

  // Providers that were renamed or folded into another one keep working:
  // point the selection at the replacement and carry its key across.
  for (const [legacyId, replacementId] of Object.entries(
    LEGACY_PROVIDER_ALIASES
  )) {
    const legacyKey = mergedSettings.apiKeys[legacyId];
    if (legacyKey && !mergedSettings.apiKeys[replacementId]) {
      mergedSettings.apiKeys[replacementId] = legacyKey;
      migrated = true;
    }
    delete mergedSettings.apiKeys[legacyId];
  }

  const normalizedProvider = normalizeProviderId(mergedSettings.provider);
  if (normalizedProvider !== mergedSettings.provider) {
    console.log(
      `Migrated provider "${mergedSettings.provider}" to "${normalizedProvider}"`
    );
    mergedSettings.provider = normalizedProvider;
    migrated = true;
  }

  // The old single-purpose geminiModel field becomes providerConfig.gemini,
  // but only if that model still exists — retired ids fall back to the default.
  if (mergedSettings.geminiModel) {
    if (PROVIDERS.gemini.models.includes(mergedSettings.geminiModel)) {
      mergedSettings.providerConfig.gemini = {
        ...mergedSettings.providerConfig.gemini,
        model: mergedSettings.geminiModel,
      };
    }
    delete mergedSettings.geminiModel;
    migrated = true;
  }

  return { settings: mergedSettings, migrated };
}

/**
 * Synced settings and the API keys kept on this device, as one settings
 * object. Keys found in the synced copy, as an older version kept them, count
 * as out of date, so the caller writes them back where they belong; keys
 * kept here win over them.
 */
export function joinSettings(synced, kept) {
  const { settings, migrated } = migrateSettings(
    kept ? { ...synced, apiKeys: kept } : synced
  );
  // The single-key field older code still reads, for the chosen provider.
  settings.apiKey = settings.apiKeys[settings.provider] || '';
  const keysInSync =
    Boolean(synced?.apiKey) ||
    Object.values(synced?.apiKeys ?? {}).some(Boolean);
  return { settings, migrated: migrated || keysInSync };
}

/** Settings split into the keys, for this device, and the rest, for sync. */
export function splitSettings(settings) {
  const shared = { ...settings };
  delete shared.apiKey;
  delete shared.apiKeys;
  // A key given only in the single-key field is the chosen provider's.
  const apiKeys = { ...settings.apiKeys };
  if (settings.apiKey && settings.provider) {
    apiKeys[settings.provider] ||= settings.apiKey;
  }
  return { apiKeys, shared };
}
