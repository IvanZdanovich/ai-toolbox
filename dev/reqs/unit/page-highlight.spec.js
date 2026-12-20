/**
 * Page highlight — unit.
 *
 * Chrome's own highlight over a control of the showcase's tab: the overlay
 * is turned on once per session, the control scrolled to and outlined, and
 * taken away only where one was drawn.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  hideHighlight,
  highlightNode,
} from '../../../chrome-extension/shared/browser/page-highlight.js';
import { BROWSER_COMMANDS } from '../../../chrome-extension/constraints/agent.constraints.js';

describe('PageHighlight: Given a session on the showcase’s tab', () => {
  let session;
  const methods = () => session.send.mock.calls.map(([method]) => method);

  beforeEach(() => {
    session = { isAttached: true, send: vi.fn().mockResolvedValue({}) };
  });

  describe('PageHighlight: When two controls are outlined one after the other', () => {
    it('PageHighlight: Then the overlay is turned on once, and each is scrolled to and outlined', async () => {
      await highlightNode(session, 7);
      await highlightNode(session, 8);

      expect(methods()).toEqual([
        'DOM.enable',
        'Overlay.enable',
        'DOM.scrollIntoViewIfNeeded',
        'Overlay.highlightNode',
        'DOM.scrollIntoViewIfNeeded',
        'Overlay.highlightNode',
      ]);
      expect(session.send).toHaveBeenLastCalledWith(
        'Overlay.highlightNode',
        expect.objectContaining({ backendNodeId: 8 })
      );
    });

    it('PageHighlight: Then every command it sends is one BROWSER_COMMANDS allows', async () => {
      await highlightNode(session, 7);
      await hideHighlight(session);

      expect(
        methods().every((method) => BROWSER_COMMANDS.includes(method))
      ).toBe(true);
    });
  });

  describe('PageHighlight: When the highlight is taken away', () => {
    it('PageHighlight: Then it is hidden where one was drawn', async () => {
      await highlightNode(session, 7);

      await hideHighlight(session);

      expect(session.send).toHaveBeenLastCalledWith('Overlay.hideHighlight');
    });

    it('PageHighlight: Then nothing is sent where none was drawn, or once the tab is let go', async () => {
      await hideHighlight(session);
      await highlightNode(session, 7);
      session.isAttached = false;
      session.send.mockClear();

      await hideHighlight(session);

      expect(session.send).not.toHaveBeenCalled();
    });
  });
});
