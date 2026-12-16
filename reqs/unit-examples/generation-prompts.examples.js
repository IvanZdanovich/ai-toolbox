// Templates as the editor holds them when a Generate button is pressed.

export const replyTemplateBeingWritten = {
  name: 'Reply to a Complaint',
  prompt: 'Write a calm reply to {complaint}. Offer one fix.',
  description: 'Use when a customer complains and you need a calm reply.',
};

export const templateWithOnlyAName = { name: 'Meeting Notes' };

export const neighbouringTemplates = [
  {
    name: 'Reply to a Message',
    description: 'Use when you must answer an email or chat message.',
  },
  { name: 'Bug Ticket from Title' },
];

// More templates than the description prompt lists as neighbours.
export const largeLibrary = Array.from({ length: 40 }, (_, index) => ({
  name: `Saved template ${index + 1}`,
}));
