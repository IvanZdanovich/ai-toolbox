// The translation half of the templates a fresh install starts with. They
// follow the shape described in default-templates.js.
export const LANGUAGE_TEMPLATES = [
  {
    name: 'Context-Aware Translation',
    description:
      'Use when text must move to another language and read naturally where it will be used. Not for adapting only the idioms; use Idiom Localization.',
    prompt: `Translate this from {from_language} to {to_language}:

{text}

Where it will be used: {context}

Goal: a translation a native {to_language} speaker would write for this use. When natural wording and exact meaning conflict, keep the meaning and say what you changed.

Give these parts, in order:
1. Literal translation: close to the source, so its meaning can be checked word by word.
2. Natural translation: as a native speaker would write it for this use. If it matches the literal one, write "Same as the literal translation" instead.
3. What changed and why: only changes that matter, such as formality, an idiom that does not carry over, or a term with no equal. Leave this part out when the two versions match.
4. Use: 1 line naming the version to use.

Before you answer, check that the natural translation drops no fact, name, number, or date from the source.`,
    inputs: [
      {
        name: 'text',
        label: 'Text to translate',
        placeholder: 'Paste the text here',
        defaultValue: '',
      },
      {
        name: 'from_language',
        label: 'From',
        placeholder: 'e.g., English, Spanish, Japanese',
        defaultValue: 'English',
      },
      {
        name: 'to_language',
        label: 'To',
        placeholder: 'e.g., French, German, Chinese',
        defaultValue: 'Spanish',
      },
      {
        name: 'context',
        label: 'Where it will be used',
        placeholder: 'e.g., business email, product page, chat with a friend',
        defaultValue: 'business email',
      },
    ],
  },
  {
    name: 'Idiom Localization',
    description:
      'Use when the idioms and cultural phrases in a text must make sense to readers from another culture. Not for translating the whole text; use Context-Aware Translation.',
    prompt: `Find the idioms and culture-bound phrases in this text, and adapt them for a {target_culture} reader:

{text}

Written for: {source_culture}
Where it will be used: {context}

Goal: a {target_culture} reader understands every phrase on the first read. When a local idiom would sound forced, use plain wording instead.

Give these parts, in order:
1. Table: 1 row per phrase, with the original, what it means, and its {target_culture} replacement. Write "plain wording" before a replacement that is not an idiom.
2. Adapted text: the full text with only those phrases replaced, and everything else as close to the original as you can.

If the text holds no such phrases, say so in 1 line instead of both parts.
Before you answer, check that every phrase in the table is replaced in the adapted text, and nothing else changed.`,
    inputs: [
      {
        name: 'text',
        label: 'Text with idioms',
        placeholder: 'e.g., Let’s touch base before we boil the ocean.',
        defaultValue: '',
      },
      {
        name: 'source_culture',
        label: 'Written for',
        placeholder: 'e.g., American English, British English, Spanish (Spain)',
        defaultValue: 'American English',
      },
      {
        name: 'target_culture',
        label: 'Adapt for',
        placeholder: 'e.g., Japanese, German, Brazilian Portuguese',
        defaultValue: 'Spanish (Latin America)',
      },
      {
        name: 'context',
        label: 'Where it will be used',
        placeholder: 'e.g., marketing, business, fiction, casual chat',
        defaultValue: 'business',
      },
    ],
  },
];
