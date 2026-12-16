/**
 * Site access — unit.
 *
 * Access to websites beyond the AI providers is optional and asked for when a
 * feature first needs it. Origin: extension.adr-9.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  chromeMock,
  installChromeMock,
  uninstallChromeMock,
} from '../support/chrome-api.mock.js';
import {
  askForSiteAccess,
  hasSiteAccess,
  sitePattern,
  workflowNeedsSites,
} from '../../../chrome-extension/shared/site-access.js';
import {
  localProviderAddress,
  workflowThatFetches,
  workflowThatReadsThePage,
  workflowWithoutWebTools,
} from '../unit-examples/site-access.examples.js';

describe('SiteAccess: Given the extension installed with its providers’ addresses only', () => {
  beforeEach(() => {
    installChromeMock();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    uninstallChromeMock();
  });

  describe('SiteAccess: When a workflow is about to run', () => {
    it('SiteAccess: Then one with a step that reads the page needs websites', () => {
      expect(workflowNeedsSites(workflowThatReadsThePage)).toBe(true);
    });

    it('SiteAccess: Then one with a step that fetches needs websites', () => {
      expect(workflowNeedsSites(workflowThatFetches)).toBe(true);
    });

    it('SiteAccess: Then one with no web tools asks for nothing', () => {
      expect(workflowNeedsSites(workflowWithoutWebTools)).toBe(false);
    });

    it('SiteAccess: Then a missing workflow asks for nothing', () => {
      expect(workflowNeedsSites(undefined)).toBe(false);
    });
  });

  describe('SiteAccess: When a typed provider address is asked for', () => {
    it('SiteAccess: Then the pattern covers its host on any port', () => {
      expect(sitePattern(localProviderAddress)).toBe('http://localhost/*');
    });

    it('SiteAccess: Then an address that is not a URL is refused', () => {
      expect(() => sitePattern('not a url')).toThrow();
    });
  });

  describe('SiteAccess: When Chrome is asked', () => {
    it('SiteAccess: Then every site is asked for unless told otherwise', async () => {
      const request = vi.spyOn(chromeMock.permissions, 'request');

      await askForSiteAccess();

      expect(request).toHaveBeenCalledWith({ origins: ['<all_urls>'] });
    });

    it('SiteAccess: Then a request Chrome throws on counts as refused', async () => {
      vi.spyOn(chromeMock.permissions, 'request').mockRejectedValue(
        new Error('This function must be called during a user gesture')
      );

      expect(await askForSiteAccess()).toBe(false);
    });

    it('SiteAccess: Then a check Chrome throws on counts as not allowed', async () => {
      vi.spyOn(chromeMock.permissions, 'contains').mockRejectedValue(
        new Error('Invalid origin')
      );

      expect(await hasSiteAccess(['x'])).toBe(false);
    });
  });
});
