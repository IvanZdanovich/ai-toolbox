import {
  DEFAULT_SETTINGS,
  DEFAULT_PROVIDER_CONFIG,
  EMPTY_API_KEYS,
} from './constants.js';
import {
  LEGACY_PROVIDER_ALIASES,
  PROVIDERS,
  normalizeProviderId,
} from './providers.js';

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
