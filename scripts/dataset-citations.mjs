// v1 exposes product/version/ordinal, but the DB also keys releases by package.
const external = new Set(['external-ghsa', 'external-cve']);

export const releaseJoin = 'JOIN releases r ON r.product = c.product AND r.package = c.package AND r.version = c.version';

export function citationLookup(db) {
  return db.prepare(
    `SELECT r.notes_path FROM changes c ${releaseJoin}
     WHERE c.product = ? AND c.version = ? AND c.ordinal = ? LIMIT 2`,
  );
}

// A missing lookup is reserved for the validator's documented shape-only mode.
export function resolveCitation(input, lookup) {
  const id = input?.change_id;
  const parts = typeof id === 'string' ? id.split('/') : [];
  const namespace = parts.shift();
  const ordinal = parts.pop();
  const version = parts.join('/');
  if (!namespace || !/^[a-z0-9][a-z0-9-]*$/.test(namespace) ||
      (namespace.startsWith('external-') && !external.has(namespace))) {
    return { rule: 'change_id.namespace', message: 'Expected a product slug, external-ghsa or external-cve' };
  }
  if (!parts.length || parts.some(part => !part.trim())) {
    return { rule: 'change_id.version', message: 'Expected namespace/version/ordinal with a nonempty middle' };
  }
  if (!/^[1-9]\d*$/.test(ordinal) || !Number.isSafeInteger(Number(ordinal))) {
    return { rule: 'change_id.ordinal', message: 'Expected a positive safe integer ordinal' };
  }

  const url = input.source_url;
  if (typeof url !== 'string' || !/^https?:\/\/[^/?#\\\s]/i.test(url) || /[\s\\]/.test(url) || !URL.canParse(url)) {
    return {
      rule: external.has(namespace) ? 'citation.external_no_url' : 'source_url',
      message: 'Expected a valid HTTP(S) source_url',
    };
  }
  if (external.has(namespace)) return { kind: 'external' };
  if (namespace !== input.product || version !== input.version) {
    return { rule: 'citation.mismatch', message: 'change_id must match input.product and input.version' };
  }
  if (!lookup) return { kind: 'unchecked' };

  const rows = lookup.all(namespace, version, Number(ordinal));
  if (!rows.length) return { rule: 'citation.unresolved', message: 'No change found for ' + id };
  if (rows.length > 1) {
    return { rule: 'citation.ambiguous', message: 'Multiple packages match ' + id + ' and v1 cannot distinguish them' };
  }
  return { kind: 'corpus', notesPath: rows[0].notes_path };
}

export function integerArg(raw) {
  return /^[+-]?\d+$/.test(raw) && Number.isSafeInteger(Number(raw)) ? Number(raw) : NaN;
}
