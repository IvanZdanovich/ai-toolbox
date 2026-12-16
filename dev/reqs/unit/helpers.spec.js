/**
 * Helpers — unit.
 *
 * The small pure functions the rest of the extension shares, with time passed
 * in rather than read from the clock.
 */

import { describe, it, expect } from 'vitest';
import {
  formatRelativeTime,
  generateId,
  oneAtATime,
} from '../../../chrome-extension/shared/helpers.js';
import {
  noon,
  tenDaysBeforeNoon,
  thirtySecondsBeforeNoon,
  twoHoursBeforeNoon,
} from '../unit-examples/helpers.examples.js';

describe('Helpers: Given a time and the moment it is read at', () => {
  describe('Helpers: When it is shown relative to that moment', () => {
    it('Helpers: Then under a minute reads as just now', () => {
      expect(formatRelativeTime(thirtySecondsBeforeNoon, noon)).toBe(
        'just now'
      );
    });

    it('Helpers: Then hours read as hours ago', () => {
      expect(formatRelativeTime(twoHoursBeforeNoon, noon)).toBe('2 hours ago');
    });

    it('Helpers: Then a week or more reads as the date itself', () => {
      expect(formatRelativeTime(tenDaysBeforeNoon, noon)).toBe(
        new Date(tenDaysBeforeNoon).toLocaleString()
      );
    });
  });
});

describe('Helpers: Given ids made one after another', () => {
  describe('Helpers: When many are made at once', () => {
    it('Helpers: Then no two are the same', () => {
      const ids = Array.from({ length: 1000 }, generateId);

      expect(new Set(ids).size).toBe(ids.length);
    });
  });
});

describe('Helpers: Given tasks run one at a time', () => {
  describe('Helpers: When the first is still running as the second arrives', () => {
    it('Helpers: Then the second starts only once the first has settled', async () => {
      const inTurn = oneAtATime();
      const order = [];
      const first = Promise.withResolvers();

      const a = inTurn(async () => {
        order.push('first starts');
        await first.promise;
        order.push('first ends');
      });
      const b = inTurn(async () => order.push('second starts'));
      await Promise.resolve();
      first.resolve();
      await Promise.all([a, b]);

      expect(order).toEqual(['first starts', 'first ends', 'second starts']);
    });
  });

  describe('Helpers: When the first fails', () => {
    it('Helpers: Then the second still runs', async () => {
      const inTurn = oneAtATime();

      const failed = inTurn(async () => {
        throw new Error('nope');
      });
      const next = inTurn(async () => 'ran');

      await expect(failed).rejects.toThrow('nope');
      await expect(next).resolves.toBe('ran');
    });
  });
});
