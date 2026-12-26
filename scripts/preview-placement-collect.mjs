export const collectPlacementResults = (groupReports, requiredChecks) => {
  const errors = [];
  const rows = [];
  const timings = [];
  const expected = [...requiredChecks];
  const expectedSet = new Set(expected);
  const seenGroups = new Set();

  for (const report of groupReports) {
    seenGroups.add(report.name);
    if (report.exitCode !== 0) errors.push(`group-${report.name}: exit ${report.exitCode}`);
    if (/browser launch failed|Page crashed|Target closed|Uncaught|ERR_MODULE_NOT_FOUND/.test(report.stderr ?? "")) {
      errors.push(`group-${report.name}: browser or runner error in stderr`);
    }
    if (!Array.isArray(report.rows) || report.rows.length === 0) {
      errors.push(`group-${report.name}: missing or empty result rows`);
      continue;
    }
    for (const row of report.rows) {
      if (typeof row?.name !== "string" || typeof row?.pass !== "boolean") {
        errors.push(`group-${report.name}: malformed result row`);
        continue;
      }
      if (row.name.startsWith("runner-error-")) errors.push(`group-${report.name}: ${row.name}`);
      rows.push({ ...row, group: report.name });
    }
    timings.push(...(report.timings ?? []));
  }

  const counts = new Map();
  for (const row of rows) counts.set(row.name, (counts.get(row.name) ?? 0) + 1);
  for (const id of expected) {
    const count = counts.get(id) ?? 0;
    if (count !== 1) errors.push(`required-${id}: expected exactly once, found ${count}`);
  }
  for (const [id, count] of counts) {
    if (!expectedSet.has(id)) errors.push(`required-unexpected-${id}: not in the required set (found ${count})`);
  }
  for (const row of rows) {
    if (!row.pass) errors.push(`failed-${row.name}: ${row.group}`);
  }
  return {
    ok: errors.length === 0,
    errors,
    rows,
    timings,
    count: rows.length,
    expectedCount: expected.length,
    groups: [...seenGroups],
  };
};
