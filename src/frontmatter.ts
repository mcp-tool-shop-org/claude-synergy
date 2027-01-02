import matter from 'gray-matter';

function rejectJavaScriptEngine(): never {
  throw new Error('JavaScript frontmatter engine is disabled for security.');
}

const SAFE_MATTER_OPTIONS = {
  engines: {
    js: rejectJavaScriptEngine,
    javascript: rejectJavaScriptEngine,
  },
};

/**
 * Parse Markdown YAML frontmatter with gray-matter's JavaScript evaluation
 * engines explicitly disabled so untrusted Markdown cannot execute code.
 */
export function parseFrontmatter(raw: string): matter.GrayMatterFile<string> {
  return matter(raw, SAFE_MATTER_OPTIONS);
}
