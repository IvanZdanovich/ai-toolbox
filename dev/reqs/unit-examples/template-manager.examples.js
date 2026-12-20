/** Templates as the user writes them, before the manager adds ids and dates. */

export const emailDraftTemplate = {
  name: 'Email draft',
  description: 'Drafts a reply',
  prompt: 'Write an email about {topic}',
};

export const meetingNotesTemplate = {
  name: 'Meeting notes',
  description: 'Summarises a meeting',
  prompt: 'Summarise these notes: {notes}',
};
