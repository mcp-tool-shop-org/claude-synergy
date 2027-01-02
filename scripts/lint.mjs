#!/usr/bin/env node
// Lightweight static linter for claude-synergy (zero external dependencies).
// Catches unsafe execution patterns, accidental debugger statements, stdio
// transport corruption in the MCP server, and hardcoded local home paths.

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

const RULES = [
  {
    id: 'no-eval',
    pattern: /(?<!\.)\b(?:eval|new\s+Function)\s*\(/,
    message: 'Avoid dynamic code evaluation (eval / new Function)',
  },
  {
    id: 'no-debugger',
    pattern: /\bdebugger\b/,
    message: 'Remove debugger statement',
  },
  {
    id: 'no-shell-exec',
    pattern: /(?<!\.)\b(?:exec|execSync)\s*\(/,
    message: 'Avoid shell-backed exec/execSync; use execFile/execFileSync with argv arrays',
  },
  {
    id: 'no-hardcoded-home-path',
    pattern: /(?:[A-Za-z]:\\Users\\|\/Users\/|\/home\/)[A-Za-z0-9._-]+/,
    message: 'Avoid hardcoded local user home paths',
  },
  {
    id: 'no-mcp-stdout-log',
    onlyFiles: new Set(['src/mcp-server.ts']),
    pattern: /\bconsole\.log\s*\(/,
    message: 'Never write console.log in src/mcp-server.ts (stdout carries MCP JSON-RPC)',
  },
];

function collectTsFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectTsFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      out.push(full);
    }
  }
  return out;
}

const files = collectTsFiles(join(ROOT, 'src'));
const violations = [];

for (const file of files) {
  const rel = relative(ROOT, file).replace(/\\/g, '/');
  const lines = readFileSync(file, 'utf-8').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Skip single-line comments
    if (/^\s*\/\//.test(line)) continue;
    for (const rule of RULES) {
      if (rule.onlyFiles && !rule.onlyFiles.has(rel)) continue;
      if (rule.pattern.test(line)) {
        violations.push(`${rel}:${i + 1}: [${rule.id}] ${rule.message}`);
      }
    }
  }
}

if (violations.length > 0) {
  for (const v of violations) {
    process.stderr.write(`${v}\n`);
  }
  process.stderr.write(`\n✗ lint failed with ${violations.length} violation(s)\n`);
  process.exit(1);
}

process.stdout.write(`✓ lint passed (${files.length} files checked)\n`);
