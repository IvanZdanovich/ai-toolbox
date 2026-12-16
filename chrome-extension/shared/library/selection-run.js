import { extractVariables } from '../helpers.js';

/**
 * How a template runs on text picked on a web page.
 *
 * The selection fills the variable named `selected_text` if there is one, else
 * the first that has no default of its own. A template with nothing to fill
 * gets the selection after its prompt.
 */

function inputsOf(template) {
  return (
    template.inputs ||
    extractVariables(template.prompt).map((name) => ({ name }))
  );
}

function selectionInput(inputs) {
  return (
    inputs.find(({ name }) => name === 'selected_text') ||
    inputs.find(({ defaultValue }) => !defaultValue) ||
    inputs[0]
  );
}

/** Whether the selection and the defaults leave something for the user to fill. */
export function needsMoreThanSelection(template) {
  const inputs = inputsOf(template);
  const filled = selectionInput(inputs);
  return inputs.some((input) => input !== filled && !input.defaultValue);
}

export function selectionInputs(template, selectedText) {
  const filled = selectionInput(inputsOf(template));
  return filled ? { [filled.name]: selectedText } : {};
}

/** The template to run, with room made for the selection when it has none. */
export function templateForSelection(template) {
  return inputsOf(template).length > 0
    ? template
    : { ...template, prompt: `${template.prompt}\n\n{selected_text}` };
}
