import {
  IconHelper,
  WORKFLOW_STEP_TYPES,
  formatRelativeTime,
  sanitizeText,
  truncateText,
} from '../shared/index.js';

// The markup of one entry in each of the panel's lists. `data-id` and
// `data-action` are what the panel's click handling reads.

// Says what clicking the card does. Hidden from assistive tech, which has the
// card's title button for it.
const RUN_HINT = '<span class="card-run-hint" aria-hidden="true">Run →</span>';

export function templateCardHTML(template) {
  return `
      <div class="template-card" data-id="${sanitizeText(template.id)}">
        <div class="template-card-header">
          <h3 class="template-card-title">
            <button type="button" class="template-card-open">${sanitizeText(template.name)}</button>
          </h3>
          <div class="template-card-actions">
            <button type="button" class="action-btn edit" data-action="edit" title="Edit template" aria-label="Edit template ${sanitizeText(template.name)}">
              ${IconHelper.iconHTML('edit', 'sm')}
            </button>
            <button type="button" class="action-btn delete" data-action="delete" title="Delete template" aria-label="Delete template ${sanitizeText(template.name)}">
              ${IconHelper.iconHTML('delete', 'sm')}
            </button>
          </div>
        </div>
        ${template.description ? `<p class="template-card-description">${sanitizeText(template.description)}</p>` : ''}
        <p class="template-card-meta">
          Variables: ${(template.inputs || []).length} •
          Created: ${formatRelativeTime(template.createdAt)}
          ${RUN_HINT}
        </p>
      </div>`;
}

export function workflowCardHTML(workflow) {
  const agentSteps = workflow.steps.filter(
    (step) => step.type === WORKFLOW_STEP_TYPES.AGENT
  ).length;

  return `
      <div class="template-card workflow-card" data-id="${sanitizeText(workflow.id)}">
        <div class="template-card-header">
          <h3 class="template-card-title">
            <button type="button" class="template-card-open">${sanitizeText(workflow.name)}</button>
          </h3>
          <div class="template-card-actions">
            <button type="button" class="action-btn edit" data-action="edit" title="Edit workflow" aria-label="Edit workflow ${sanitizeText(workflow.name)}">${IconHelper.iconHTML('edit', 'sm')}</button>
            <button type="button" class="action-btn delete" data-action="delete" title="Delete workflow" aria-label="Delete workflow ${sanitizeText(workflow.name)}">${IconHelper.iconHTML('delete', 'sm')}</button>
          </div>
        </div>
        ${workflow.description ? `<p class="template-card-description">${sanitizeText(workflow.description)}</p>` : ''}
        <div class="workflow-card-steps">
          ${workflow.steps
            .map(
              (step) =>
                `<span class="step-chip step-chip-${step.type}" title="${sanitizeText(step.name)}${step.type === WORKFLOW_STEP_TYPES.AGENT ? ' (agent)' : ''}">${sanitizeText(step.name)}</span>`
            )
            .join('<span class="step-arrow" aria-hidden="true">→</span>')}
        </div>
        <p class="template-card-meta">
          ${workflow.steps.length} step${workflow.steps.length === 1 ? '' : 's'}${agentSteps > 0 ? ` • ${agentSteps} agent` : ''} •
          Created: ${formatRelativeTime(workflow.createdAt)}
          ${RUN_HINT}
        </p>
      </div>`;
}

// Longer than this, a result starts folded to a few lines.
const FOLD_AT = { chars: 240, lines: 4 };

function historyResultHTML({ result, error, status }) {
  if (!result) {
    const why =
      error ||
      (status === 'cancelled' ? 'Stopped before it finished' : 'No result');
    return `<p class="history-entry-result history-entry-result--empty${error ? ' history-entry-error' : ''}">${sanitizeText(why)}</p>`;
  }
  const long =
    result.length > FOLD_AT.chars || result.split('\n').length > FOLD_AT.lines;
  return `
        <p class="history-entry-result${long ? ' folded' : ''}">${sanitizeText(result)}</p>
        ${long ? '<button type="button" class="history-entry-more" data-action="expand" aria-expanded="false">Show more</button>' : ''}`;
}

export function historyEntryHTML(entry) {
  if (entry.kind === 'chat') {
    return chatEntryHTML(entry);
  }
  const inputs = Object.entries(entry.inputs || {});
  const duration =
    entry.duration > 0 ? ` • ${(entry.duration / 1000).toFixed(1)} s` : '';
  return `
      <article class="history-entry" data-id="${sanitizeText(entry.id)}">
        <h3 class="history-entry-title">${sanitizeText(entry.templateName)}</h3>
        <p class="history-entry-meta">
          <span class="status-badge ${sanitizeText(entry.status)}">${sanitizeText(entry.status)}</span>
          <span>${formatRelativeTime(entry.timestamp)}${duration}</span>
        </p>
        ${
          inputs.length > 0
            ? `<p class="history-entry-inputs">${inputs
                .map(
                  ([key, value]) =>
                    `<strong>${sanitizeText(key)}:</strong> ${sanitizeText(truncateText(String(value), 50))}`
                )
                .join(' • ')}</p>`
            : ''
        }
        ${historyResultHTML(entry)}
        <div class="history-entry-actions">
          ${
            entry.result
              ? '<button type="button" class="btn btn-small btn-secondary" data-action="copy">Copy Result</button>'
              : ''
          }
          ${
            entry.result
              ? `<button type="button" class="btn btn-small btn-primary" data-action="continue" aria-label="Continue the conversation: ${sanitizeText(entry.templateName)}">Continue</button>`
              : ''
          }
          <button type="button" class="btn btn-small btn-secondary" data-action="rerun" aria-label="Rerun ${sanitizeText(entry.templateName)}">Rerun</button>
          <button type="button" class="btn btn-small btn-secondary" data-action="delete" title="Delete entry" aria-label="Delete entry: ${sanitizeText(entry.templateName)}">${IconHelper.iconHTML('delete', 'sm')}</button>
        </div>
      </article>`;
}

// A chat kept in History: its transcript, and a way back into it.
function chatEntryHTML(entry) {
  const said = (entry.messages ?? []).filter(
    ({ role, content }) =>
      ['user', 'assistant'].includes(role) && typeof content === 'string'
  ).length;
  const name = sanitizeText(entry.templateName);
  return `
      <article class="history-entry history-entry--chat" data-id="${sanitizeText(entry.id)}">
        <h3 class="history-entry-title">${name}</h3>
        <p class="history-entry-meta">
          <span class="status-badge chat">chat</span>
          <span>${formatRelativeTime(entry.timestamp)} • ${said} ${said === 1 ? 'message' : 'messages'}</span>
        </p>
        ${historyResultHTML(entry)}
        <div class="history-entry-actions">
          <button type="button" class="btn btn-small btn-primary" data-action="continue" aria-label="Continue chat: ${name}">Continue</button>
          <button type="button" class="btn btn-small btn-secondary" data-action="copy" aria-label="Copy chat: ${name}">Copy chat</button>
          <button type="button" class="btn btn-small btn-secondary" data-action="delete" title="Delete entry" aria-label="Delete entry: ${name}">${IconHelper.iconHTML('delete', 'sm')}</button>
        </div>
      </article>`;
}
