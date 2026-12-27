import { readFileSync } from 'node:fs';
import { effectiveAccess, featureCatalog, validOverrides } from '../common/feature-access';

// Offline only. Import no Nest modules, credentials, environment files or database clients.
function preview(input: unknown) {
  if (!Array.isArray(input)) throw new Error();
  const allowed = new Set(['username', 'role', 'status', 'isRootAdmin', 'featureAccess']);
  const names = new Set<string>();
  return input.map((row) => {
    if (
      !row ||
      typeof row !== 'object' ||
      Object.keys(row).some((key) => !allowed.has(key)) ||
      typeof row.username !== 'string' ||
      !row.username.trim() ||
      names.has(row.username) ||
      !['user', 'admin'].includes(row.role) ||
      !['active', 'disabled'].includes(row.status) ||
      (row.isRootAdmin !== undefined && typeof row.isRootAdmin !== 'boolean') ||
      (row.isRootAdmin && row.role !== 'admin') ||
      (row.featureAccess !== undefined && !validOverrides(row.featureAccess))
    )
      throw new Error();
    names.add(row.username);
    const active = row.status === 'active';
    const access = effectiveAccess(row);
    const wouldLose = active ? featureCatalog.filter((f) => !access[f.key]).map((f) => f.label) : [];
    return { username: row.username, role: row.role, status: row.status, wouldLose };
  });
}

try {
  const accounts = preview(JSON.parse(readFileSync(0, 'utf8')));
  const impacted = accounts.filter((row) => row.wouldLose.length > 0);
  console.log(
    JSON.stringify({ reviewed: accounts.length, affected: impacted.length, impacted }, null, 2),
  );
} catch {
  console.error(
    'Expected a JSON array of unique projected accounts. Check fields and types in the rollout guide.',
  );
  process.exitCode = 1;
}
