import { sanitizeText } from '../helpers.js';

const GROUPS = [
  ['Cloud', ({ id, local }) => !local && id !== 'mock' && id !== 'custom'],
  ['On your computer', ({ local }) => local],
  ['Other', ({ id }) => id === 'custom' || id === 'mock'],
];

/**
 * Every provider as grouped <option>s. `note(provider)` may add a word after a
 * name, such as that its key is missing.
 */
export function providerOptionsHTML(providers, selected, note = () => '') {
  return GROUPS.map(
    ([label, belongs]) => `
    <optgroup label="${label}">
      ${providers
        .filter(belongs)
        .map(
          (provider) =>
            `<option value="${provider.id}"${provider.id === selected ? ' selected' : ''}>${sanitizeText(provider.name + note(provider))}</option>`
        )
        .join('')}
    </optgroup>`
  ).join('');
}
