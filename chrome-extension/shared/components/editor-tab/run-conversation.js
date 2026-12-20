import historyManager from '../../history-manager.js';

// The conversation about a run's result is kept with the run's History entry,
// so the run can be reopened later, from History or on coming back from
// Settings, with its result and everything said about it, and carried on.
// Shared by template-run.js and workflow-run.js.

const RESULT_ROLES = {
  template: { box: 'execute-result', content: 'result-content' },
  workflow: { box: 'run-result', content: 'run-result-content' },
};

// For a run recorded before its conversation was kept: its result, and what
// it ran on, are enough context for a follow-up.
function conversationFrom({ inputs, result }) {
  const ranOn = Object.entries(inputs ?? {})
    .map(([name, value]) => `${name}: ${value}`)
    .join('\n');
  return [
    { role: 'user', content: `Inputs:\n${ranOn || '(none)'}` },
    { role: 'assistant', content: result },
  ];
}

export const runConversationMethods = {
  // Shows the run of this.entryId as it was left. A run that produced nothing
  // has nothing to carry on from, and opens ready to run again.
  async reopenRun() {
    if (!this.entryId || !this.root) {
      return;
    }
    const entry = (await historyManager.getAllHistory()).find(
      ({ id }) => id === this.entryId
    );
    if (!this.root || !entry?.result) {
      return;
    }
    const roles = RESULT_ROLES[this.type];
    this.q(`[data-role="${roles.content}"]`).textContent = entry.result;
    this.q(`[data-role="${roles.box}"]`).classList.remove('hidden');
    this.runEntryId = entry.id;
    this.initChatThread(
      entry.messages?.length ? entry.messages : conversationFrom(entry)
    );
  },

  // After the run is recorded, and after each reply.
  async keepRunConversation() {
    if (!this.runEntryId) {
      return;
    }
    try {
      await historyManager.saveConversation(this.runEntryId, this.conversation);
    } catch (error) {
      console.error('Failed to keep the conversation in History:', error);
    }
  },
};
