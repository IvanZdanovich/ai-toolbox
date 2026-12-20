import { LIMITS } from './constants.js';

export function generateId() {
  return crypto.randomUUID();
}

/** How long before `now` the date was, in words; a week or more is a date. */
export function formatRelativeTime(date, now = Date.now()) {
  const then = new Date(date);
  const diffInSeconds = Math.floor((now - then) / 1000);

  if (diffInSeconds < 60) {
    return 'just now';
  }

  const diffInMinutes = Math.floor(diffInSeconds / 60);
  if (diffInMinutes < 60) {
    return `${diffInMinutes} minute${diffInMinutes > 1 ? 's' : ''} ago`;
  }

  const diffInHours = Math.floor(diffInMinutes / 60);
  if (diffInHours < 24) {
    return `${diffInHours} hour${diffInHours > 1 ? 's' : ''} ago`;
  }

  const diffInDays = Math.floor(diffInHours / 24);
  if (diffInDays < 7) {
    return `${diffInDays} day${diffInDays > 1 ? 's' : ''} ago`;
  }

  return then.toLocaleString();
}

// Appends a suffix, trimming the base name first so the result still fits
// within MAX_TEMPLATE_NAME_LENGTH and passes validation.
export function suffixName(name, suffix) {
  const max = LIMITS.MAX_TEMPLATE_NAME_LENGTH;
  if (name.length + suffix.length <= max) {
    return name + suffix;
  }
  return name.slice(0, Math.max(0, max - suffix.length)).trim() + suffix;
}

/**
 * Everything that keeps a template from being saved, as instructions. `field`
 * is what to correct.
 * @returns {Array<{message: string, field: string}>}
 */
export function findTemplateProblems({
  name = '',
  description = '',
  prompt = '',
}) {
  const problems = [];
  const limit = (field, what, text, max) => {
    if (text.length > max) {
      problems.push({
        message: `Shorten the ${what} by ${text.length - max} characters, to ${max}`,
        field,
      });
    }
  };

  if (name.trim().length === 0) {
    problems.push({ message: 'Give the template a name', field: 'name' });
  }
  limit('name', 'name', name, LIMITS.MAX_TEMPLATE_NAME_LENGTH);
  limit(
    'description',
    'description',
    description,
    LIMITS.MAX_TEMPLATE_DESCRIPTION_LENGTH
  );
  if (prompt.trim().length === 0) {
    problems.push({ message: 'Write a prompt', field: 'prompt' });
  }
  limit('prompt', 'prompt', prompt, LIMITS.MAX_TEMPLATE_PROMPT_LENGTH);

  return problems;
}

/** The same problems, as text alone. */
export function validateTemplate(template) {
  return findTemplateProblems(template).map(({ message }) => message);
}

export function stripTrailingSlash(url) {
  if (typeof url !== 'string') {
    return url;
  }
  let end = url.length;
  while (url[end - 1] === '/') {
    end -= 1;
  }
  return url.slice(0, end);
}

export function extractVariables(prompt) {
  const variables = [];
  // [^{}], not [^}]: a run of { with no } would be tried from every one.
  const regex = /\{([^{}]+)\}/g;
  let match;

  while ((match = regex.exec(prompt)) !== null) {
    const variable = match[1].trim();
    if (!variables.includes(variable)) {
      variables.push(variable);
    }
  }

  return variables;
}

// Sentence case, like every other label in the app: `key_points` → "Key points".
export function variableLabel(variable) {
  const words = variable.replace(/_/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function variablePlaceholder(variable) {
  return `Enter ${variable.replace(/_/g, ' ')}...`;
}

export function replaceVariables(template, values) {
  return template.replace(/\{([^{}]+)\}/g, (match, name) => {
    const key = name.trim();
    return Object.hasOwn(values, key) ? String(values[key]) : match;
  });
}

// What a template's variables start out as, for the ones that have a default.
export function defaultInputs(template) {
  return Object.fromEntries(
    (template.inputs || [])
      .filter((input) => input.defaultValue)
      .map((input) => [input.name, input.defaultValue])
  );
}

export function sanitizeText(text) {
  if (typeof text !== 'string') {
    return '';
  }

  return text.replace(/[<>"'&]/g, (char) => {
    const entityMap = {
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
      '&': '&amp;',
    };
    return entityMap[char];
  });
}

export function truncateText(text, maxLength = 100) {
  if (!text || text.length <= maxLength) {
    return text;
  }
  return text.substring(0, maxLength) + '...';
}

export function debounce(func, wait) {
  let timeout;
  const debounced = (...args) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
  debounced.cancel = () => clearTimeout(timeout);
  return debounced;
}

/**
 * Runs each task once the one before it has settled, so a task that reads
 * shared state sees what the previous one left there.
 */
export function oneAtATime() {
  let last = Promise.resolve();
  return (task) => {
    const run = last.then(task);
    last = run.catch(() => {});
    return run;
  };
}

// Waits, or rejects as soon as `signal` is aborted.
export function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const cancel = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', cancel);
      resolve();
    }, ms);
    signal?.addEventListener('abort', cancel, { once: true });
  });
}

export function copyToClipboard(text) {
  return navigator.clipboard.writeText(text).catch(() => {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    document.body.appendChild(textArea);
    textArea.select();
    document.execCommand('copy');
    document.body.removeChild(textArea);
  });
}

export function downloadAsJson(data, filename) {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  URL.revokeObjectURL(url);
}

export function parseJsonFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result);
        resolve(data);
      } catch {
        reject(new Error('Invalid JSON file'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsText(file);
  });
}
