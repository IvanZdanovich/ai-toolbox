/**
 * Where the toolbox assistant's speech bubbles open: towards the roomier side,
 * kept inside the page, with the tail pointing at the toolbox.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { placeBubbles } from '../../../chrome-extension/shared/components/assistant/assistant-bubbles.js';
import {
  toolboxFigure,
  edgeMargin,
  sidePanelPage,
  bubbleWidth,
  standingBottomRight,
  standingTopLeftOfCentre,
  standingTopRightOfCentre,
  walkingOffLeftEdge,
} from '../unit-examples/assistant-bubbles.examples.js';

const centreOf = (at) => at.x + toolboxFigure.width / 2;

describe('AssistantBubbles: Given bubbles as wide as most of a side panel', () => {
  let bubbles;

  const place = (at) => {
    placeBubbles(bubbles, {
      at,
      figure: toolboxFigure,
      page: sidePanelPage,
      margin: edgeMargin,
    });
    return {
      left: parseFloat(bubbles.style.left),
      tail: parseFloat(bubbles.style.getPropertyValue('--tail-left')),
      tailRight: parseFloat(bubbles.style.getPropertyValue('--tail-right')),
    };
  };

  beforeEach(() => {
    bubbles = document.createElement('div');
    Object.defineProperty(bubbles, 'offsetWidth', { value: bubbleWidth });
  });

  describe('AssistantBubbles: When the toolbox stands in the bottom-right corner', () => {
    it('AssistantBubbles: Then they open above it, lined up with its right edge', () => {
      const { left } = place(standingBottomRight);

      expect(bubbles.className).toBe('above from-right');
      expect(left + bubbleWidth).toBe(
        standingBottomRight.x + toolboxFigure.width
      );
      expect(bubbles.style.bottom).toBe(
        `${sidePanelPage.height - standingBottomRight.y + 2}px`
      );
    });

    it('AssistantBubbles: Then the tail points at the toolbox from either side', () => {
      const { left, tail, tailRight } = place(standingBottomRight);

      expect(left + tail).toBe(centreOf(standingBottomRight));
      expect(tail + tailRight).toBe(bubbleWidth);
    });
  });

  describe('AssistantBubbles: When the toolbox stands near the top, left of centre', () => {
    it('AssistantBubbles: Then they open below it without passing the right edge', () => {
      const { left } = place(standingTopLeftOfCentre);

      expect(bubbles.className).toBe('below');
      expect(left + bubbleWidth).toBe(sidePanelPage.width - edgeMargin);
      expect(bubbles.style.top).toBe(
        `${standingTopLeftOfCentre.y + toolboxFigure.height + 4}px`
      );
    });

    it('AssistantBubbles: Then the tail still points at the toolbox', () => {
      const { left, tail } = place(standingTopLeftOfCentre);

      expect(left + tail).toBe(centreOf(standingTopLeftOfCentre));
    });
  });

  describe('AssistantBubbles: When the toolbox stands near the top, right of centre', () => {
    it('AssistantBubbles: Then they do not pass the left edge', () => {
      const { left, tail } = place(standingTopRightOfCentre);

      expect(left).toBe(edgeMargin);
      expect(left + tail).toBe(centreOf(standingTopRightOfCentre));
    });
  });

  describe('AssistantBubbles: When a scene walks the toolbox off the page', () => {
    it('AssistantBubbles: Then the tail stays clear of the rounded corner', () => {
      const { left, tail } = place(walkingOffLeftEdge);

      expect(left).toBe(edgeMargin);
      expect(tail).toBeGreaterThan(0);
      expect(left + tail).toBeGreaterThan(centreOf(walkingOffLeftEdge));
    });
  });
});
