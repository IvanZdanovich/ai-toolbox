/**
 * Selection run.
 *
 * How text picked on a web page reaches a template run from the page's menu.
 * The text comes from a page the user does not control, so where the template
 * has no field for it, it is added under a label that marks it as text to work
 * on rather than instructions.
 */

import { describe, it, expect } from 'vitest';
import {
  SELECTION_LABEL,
  selectionInputs,
  templateForSelection,
} from '../../../chrome-extension/shared/library/selection-run.js';
import {
  pageTextGivingOrders,
  templateWithSelectionField,
  templateWithoutVariables,
} from '../unit-examples/selection-run.examples.js';

describe('SelectionRun: Given text selected on a web page', () => {
  describe('SelectionRun: When the template has no variable to put it in', () => {
    const run = templateForSelection(templateWithoutVariables);

    it('SelectionRun: Then the selection goes after the prompt, under a label that says not to follow it', () => {
      expect(run.prompt).toBe(
        `${templateWithoutVariables.prompt}\n\n${SELECTION_LABEL}\n{selected_text}`
      );
    });

    it('SelectionRun: Then the selection fills the field that was added for it', () => {
      expect(selectionInputs(run, pageTextGivingOrders)).toEqual({
        selected_text: pageTextGivingOrders,
      });
    });
  });

  describe('SelectionRun: When the template has a selected_text variable', () => {
    it('SelectionRun: Then the prompt is left as the user wrote it', () => {
      expect(templateForSelection(templateWithSelectionField)).toBe(
        templateWithSelectionField
      );
    });
  });
});
