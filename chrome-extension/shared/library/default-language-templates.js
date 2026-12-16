// The translation half of the templates a fresh install starts with.
export const LANGUAGE_TEMPLATES = [
  {
    name: 'Context-Aware Translation',
    description: 'Translate text so it reads naturally where it will be used',
    prompt: `Translate this from {from_language} to {to_language}:

{text}

Where it will be used: {context}

Give these parts, in order:
1. Literal translation: close to the source, so its meaning can be checked word by word.
2. Natural translation: how a native {to_language} speaker would write it for this use. If it matches the literal one, say so and do not repeat it.
3. What changed and why: only the changes that matter, such as formality, an idiom that does not carry over, or a term with no equal. Leave this part out when the two versions match.

End with one line saying which version to use.`,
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
    description: 'Swap idioms for ones a reader in another culture knows',
    prompt: `Find the idioms and culture-bound phrases in this text, and adapt them for a {target_culture} reader:

{text}

Written for: {source_culture}
Where it will be used: {context}

Give these parts, in order:
1. A table with one row per phrase: the original, what it means, and the {target_culture} phrase that replaces it. Use a real idiom from that culture. Where none fits, write "plain wording" and give it.
2. The full text with only those phrases replaced. Keep everything else as close to the original as you can.

If the text holds no such phrases, say so in one line instead of the table and the text.`,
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
