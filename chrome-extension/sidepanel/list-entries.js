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

export function historyEntryHTML(entry) {
  return `
      <div class="history-entry" data-id="${sanitizeText(entry.id)}">
        <div class="history-entry-header">
          <h3 class="history-entry-title">${sanitizeText(entry.templateName)}</h3>
          <div class="history-entry-time">
            <span class="status-badge ${sanitizeText(entry.status)}">${sanitizeText(entry.status)}</span>
            ${formatRelativeTime(entry.timestamp)}
          </div>
        </div>
        ${
          Object.keys(entry.inputs || {}).length > 0
            ? `
          <div class="history-entry-inputs">
            ${Object.entries(entry.inputs)
              .map(
                ([key, value]) =>
                  `<strong>${sanitizeText(key)}:</strong> ${sanitizeText(truncateText(String(value), 50))}`
              )
              .join(' • ')}
          </div>
        `
            : ''
        }
        <div class="history-entry-result">
          ${entry.result ? sanitizeText(truncateText(entry.result, 150)) : 'No result'}
        </div>
        <div class="history-entry-actions">
          ${
            entry.result
              ? '<button type="button" class="btn btn-small btn-secondary" data-action="copy">Copy Result</button>'
              : ''
          }
          <button type="button" class="btn btn-small btn-secondary" data-action="rerun" aria-label="Rerun ${sanitizeText(entry.templateName)}">Rerun</button>
          <button type="button" class="btn btn-small btn-secondary" data-action="delete" title="Delete entry" aria-label="Delete entry: ${sanitizeText(entry.templateName)}">${IconHelper.iconHTML('delete', 'sm')}</button>
        </div>
      </div>`;
}
