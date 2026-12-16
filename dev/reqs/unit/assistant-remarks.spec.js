/**
 * The toolbox's tips: one on its own, then none until it is touched.
 * Origin: extension.adr-5.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const stored = { value: {} };

vi.mock('../../../chrome-extension/shared/storage/storage.js', () => ({
  default: {
    getAssistant: vi.fn(async () => ({
      shown: true,
      chatty: true,
      hintsSeen: [],
      ...stored.value,
    })),
    setAssistant: vi.fn(async (changes) => {
      stored.value = { ...stored.value, ...changes };
      return true;
    }),
  },
}));

const { Remarks } =
  await import('../../../chrome-extension/shared/components/assistant/assistant-remarks.js');

const tips = [
  { id: 'first', text: 'First tip' },
  { id: 'second', text: 'Second tip' },
];
// From start, or from a touch, to the tip; and a little to spare.
const TIP_DUE_MS = 12_500;

describe('AssistantRemarks: Given the toolbox’s bubbles and a doubled figure', () => {
  let bubbles;
  let figure;
  let remarks;
  const said = () => bubbles.querySelector('.assistant-remark p')?.textContent;
  const sayings = () => bubbles.querySelectorAll('.assistant-remark').length;

  beforeEach(() => {
    vi.useFakeTimers();
    stored.value = {};
    bubbles = document.createElement('div');
    document.body.append(bubbles);
    figure = { react: vi.fn() };
    remarks = new Remarks({ bubbles, figure, hints: () => tips });
  });

  afterEach(() => {
    remarks.stop();
    bubbles.remove();
    vi.useRealTimers();
  });

  describe('AssistantRemarks: When it is left alone', () => {
    it('AssistantRemarks: Then it says one tip, talking as it does, and remembers it', async () => {
      await remarks.start();

      await vi.advanceTimersByTimeAsync(TIP_DUE_MS);

      expect(tips.map(({ text }) => text)).toContain(said());
      expect(figure.react).toHaveBeenCalledWith('talk');
      expect(stored.value.hintsSeen).toHaveLength(1);
    });

    it('AssistantRemarks: Then the tip it says is the one its random pick lands on', async () => {
      remarks.stop();
      remarks = new Remarks({
        bubbles,
        figure,
        hints: () => tips,
        random: () => 0.99,
      });
      await remarks.start();

      await vi.advanceTimersByTimeAsync(TIP_DUE_MS);

      expect(said()).toBe(tips.at(-1).text);
    });

    it('AssistantRemarks: Then it says no second tip, however long it waits', async () => {
      await remarks.start();
      await vi.advanceTimersByTimeAsync(TIP_DUE_MS);
      remarks.dismiss();

      await vi.advanceTimersByTimeAsync(10 * 60_000);

      expect(sayings()).toBe(0);
      expect(stored.value.hintsSeen).toHaveLength(1);
    });

    it('AssistantRemarks: Then with tips off, it says nothing', async () => {
      stored.value = { chatty: false };

      await remarks.start();
      await vi.advanceTimersByTimeAsync(TIP_DUE_MS);

      expect(sayings()).toBe(0);
    });
  });

  describe('AssistantRemarks: When it is touched after its tip', () => {
    it('AssistantRemarks: Then one more tip may come, one it has not said', async () => {
      await remarks.start();
      await vi.advanceTimersByTimeAsync(TIP_DUE_MS);
      const first = said();

      remarks.touched();
      await vi.advanceTimersByTimeAsync(TIP_DUE_MS);

      expect(said()).toBeDefined();
      expect(said()).not.toBe(first);
    });
  });

  describe('AssistantRemarks: When a tip is due', () => {
    it('AssistantRemarks: Then it picks among those not yet seen', async () => {
      stored.value = { hintsSeen: ['first'] };

      expect(await remarks.offerTip()).toBe(true);

      expect(said()).toBe('Second tip');
      expect(stored.value.hintsSeen).toEqual(['first', 'second']);
    });

    it('AssistantRemarks: Then once every tip is seen, they start over', async () => {
      stored.value = { hintsSeen: ['first', 'second'] };

      expect(await remarks.offerTip()).toBe(true);

      expect(stored.value.hintsSeen).toHaveLength(1);
    });

    it('AssistantRemarks: Then while something works, it waits and tries again', async () => {
      remarks.setBusy(true);

      expect(await remarks.offerTip()).toBe(false);
      remarks.setBusy(false);
      await vi.advanceTimersByTimeAsync(10_000);

      expect(sayings()).toBe(1);
    });

    it('AssistantRemarks: Then while it is off in a scene, it waits', async () => {
      remarks = new Remarks({
        bubbles,
        figure,
        hints: () => tips,
        away: () => true,
      });

      expect(await remarks.offerTip()).toBe(false);
      expect(sayings()).toBe(0);
    });

    it('AssistantRemarks: Then while a notification is up, it gives it the floor', async () => {
      bubbles.insertAdjacentHTML('beforeend', '<div class="toast">Saved</div>');

      expect(await remarks.offerTip()).toBe(false);
      expect(sayings()).toBe(0);
    });

    it('AssistantRemarks: Then a screen with no tips gets none', async () => {
      remarks = new Remarks({ bubbles, figure });

      expect(await remarks.offerTip()).toBe(false);
    });
  });

  describe('AssistantRemarks: When a tip is up', () => {
    it('AssistantRemarks: Then it has no close button and goes when clicked', () => {
      remarks.say('Clickable');

      expect(bubbles.querySelector('.assistant-remark button')).toBeNull();
      bubbles.querySelector('.assistant-remark').click();

      expect(sayings()).toBe(0);
    });

    it('AssistantRemarks: Then it goes on its own once read', () => {
      remarks.say('Short one');

      vi.advanceTimersByTime(5_000);

      expect(sayings()).toBe(0);
    });

    it('AssistantRemarks: Then turning tips off takes it away', () => {
      remarks.say('Chatter');

      remarks.setChatty(false);

      expect(sayings()).toBe(0);
    });
  });
});
