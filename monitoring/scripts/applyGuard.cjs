// One-time, idempotent import-only migration; preserve all existing test logic.
const fs = require('node:fs');
const path = require('node:path');
const dir = path.join(process.cwd(), 'monitoring', 'tests');
const names = ['availability', 'concurrentWorkload', 'cpu', 'cpuAlerts', 'diskIO', 'filesystem', 'grafana', 'memory', 'processMemory', 'processThreads', 'ramAlerts'];
const changes = [];
for (const name of names) {
  const file = path.join(dir, name + '.spec.ts');
  const original = fs.readFileSync(file, 'utf8');
  if (/from\s*['"]\.\.\/utils\/guardedTest['"]/.test(original)) continue;
  const pattern = /import\s*\{([^{}]+)\}\s*from\s*(['"])@playwright\/test\2\s*;/g;
  const matches = [...original.matchAll(pattern)].filter(m => {
    const fields = m[1].split(',').map(x => x.trim());
    return fields.includes('test') && fields.includes('expect');
  });
  if (matches.length !== 1) throw new Error(`Unexpected test import in ${file}; no files modified. Review manually.`);
  const match = matches[0];
  const others = match[1].split(',').map(x => x.trim()).filter(x => x && x !== 'test' && x !== 'expect');
  const newline = original.includes('\r\n') ? '\r\n' : '\n';
  const replacement = 'import { test, expect } from "../utils/guardedTest";' +
    (others.length ? newline + `import { ${others.join(', ')} } from "@playwright/test";` : '');
  changes.push({ file, updated: original.slice(0, match.index) + replacement + original.slice(match.index + match[0].length) });
}
for (const change of changes) {
  fs.writeFileSync(change.file, change.updated, 'utf8');
  console.log('Updated test import:', path.basename(change.file));
}
console.log(`${changes.length} files updated; all ${names.length} monitoring specs use the infrastructure fixture.`);
