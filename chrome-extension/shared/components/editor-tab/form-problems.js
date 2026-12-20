import { sanitizeText } from '../../helpers.js';

// What keeps an edit form from being saved, listed in one place above its
// buttons. Each editor lists its own as { message, find }, with find() returning
// the field to correct, if there is one.

export function formProblemsHTML() {
  return '<div data-role="form-problems" class="form-errors hidden" role="alert" tabindex="-1"></div>';
}

export const formProblemsMethods = {
  // Returns whether there are any. Once shown the list follows what is typed,
  // so that a problem goes away with its cause.
  showProblems() {
    const problems = this.updateProblems();
    if (problems.length > 0) {
      const summary = this.q('[data-role="form-problems"]');
      summary.focus();
      summary.scrollIntoView?.({ block: 'nearest' });
    }
    return problems.length > 0;
  },

  updateProblems() {
    this.problems =
      this.type === 'template'
        ? this.findTemplateProblems()
        : this.findWorkflowProblems();
    this.qa('[aria-invalid]').forEach((field) =>
      field.removeAttribute('aria-invalid')
    );
    this.problems.forEach(({ find }) =>
      find?.()?.setAttribute('aria-invalid', 'true')
    );

    const summary = this.q('[data-role="form-problems"]');
    summary.classList.toggle('hidden', this.problems.length === 0);
    const html = `
      <p>Not saved yet:</p>
      <ul>${this.problems
        .map(({ message, find }, index) =>
          find
            ? `<li><button type="button" class="link-btn" data-problem="${index}">${sanitizeText(message)}</button></li>`
            : `<li>${sanitizeText(message)}</li>`
        )
        .join('')}</ul>`;
    // Only when it says something else: every change is read out.
    if (this.shownProblems !== html) {
      this.shownProblems = html;
      summary.innerHTML = html;
    }
    return this.problems;
  },

  bindProblems() {
    const form = this.q('form');
    // The list says what is missing, in the same words for every field.
    form.noValidate = true;
    form.addEventListener('input', () => this.refreshProblems());
    form.addEventListener('change', () => this.refreshProblems());

    this.q('[data-role="form-problems"]').addEventListener('click', (e) => {
      const field = this.problems[e.target.dataset.problem]?.find();
      const closed = field?.closest('details:not([open])');
      if (closed) {
        closed.open = true;
      }
      field?.focus();
    });
  },

  refreshProblems() {
    if (this.problems?.length > 0) {
      this.updateProblems();
    }
  },
};
