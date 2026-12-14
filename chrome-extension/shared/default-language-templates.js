// The translation half of the templates a fresh install starts with.
export const LANGUAGE_TEMPLATES = [
  {
    name: 'Context-Aware Translation',
    description: 'Translate text with cultural and contextual understanding',
    prompt: `Translate this from {from_language} to {to_language}:

{text}

Context it will be used in: {context}

Give:
1. **Literal translation** — accurate, unpolished, so meaning can be
   checked against the source.
2. **Natural translation** — how a native {to_language} speaker would
   actually write this for {context}. If it's identical to the literal
   version, say so instead of repeating the text.
3. **What changed and why** — only the adaptations that matter (register,
   an idiom that doesn't carry over, a term with no direct equivalent).
   Skip this section if the literal and natural versions matched.

Use the natural translation as the version to use unless the differences
section says otherwise.`,
    inputs: [
      {
        name: 'text',
        label: 'Text to Translate',
        placeholder: 'Enter the text you want to translate...',
        defaultValue: '',
      },
      {
        name: 'from_language',
        label: 'From Language',
        placeholder: 'e.g., English, Spanish, Japanese',
        defaultValue: 'English',
      },
      {
        name: 'to_language',
        label: 'To Language',
        placeholder: 'e.g., French, German, Chinese',
        defaultValue: 'Spanish',
      },
      {
        name: 'context',
        label: 'Context',
        placeholder:
          'e.g., business email, marketing copy, casual conversation',
        defaultValue: 'business email',
      },
    ],
  },
  {
    name: 'Idiom Localization',
    description: 'Replace idioms with culturally equivalent expressions',
    prompt: `Find the idioms and culture-specific expressions in this text and
replace them for a {target_culture} audience:

{text}

Source culture: {source_culture}
Context: {context}

For each idiom found, give one table row: the original phrase, its literal
meaning, and the {target_culture} equivalent (an actual idiom there, not a
literal translation) — or "no equivalent, translate literally" if none
exists and forcing one would sound stranger than plain language.

If the text has no idioms or culture-bound expressions to localize, say so
plainly instead of inventing table rows.

Then give the full text with only those replacements made — everything
else stays as close to the original as possible.`,
    inputs: [
      {
        name: 'text',
        label: 'Text with Idioms',
        placeholder: 'Enter text containing idioms or cultural expressions...',
        defaultValue: '',
      },
      {
        name: 'source_culture',
        label: 'Source Culture',
        placeholder: 'e.g., American English, British English, Spanish (Spain)',
        defaultValue: 'American English',
      },
      {
        name: 'target_culture',
        label: 'Target Culture',
        placeholder: 'e.g., Japanese, German, Brazilian Portuguese',
        defaultValue: 'Spanish (Latin America)',
      },
      {
        name: 'context',
        label: 'Context',
        placeholder: 'e.g., marketing, business, literature, casual',
        defaultValue: 'business',
      },
    ],
  },
];
