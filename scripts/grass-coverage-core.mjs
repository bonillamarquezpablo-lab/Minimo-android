export function summarizeGrassCoverage(rows, expectedIslands = 13) {
  const numeric = value => {
    if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  };
  const islands = (Array.isArray(rows) ? rows : []).map(row => {
    const target = numeric(row?.target);
    const instances = numeric(row?.instances);
    const measuredFill = numeric(row?.fillPct);
    const fillPct = measuredFill !== null
      ? measuredFill
      : target !== null && target > 0 && instances !== null
        ? Number((instances / target * 100).toFixed(1)) : null;
    const shortfall = target !== null && instances !== null
      ? Math.max(0, target - instances) : null;
    return {
      islandIndex: numeric(row?.islandIndex),
      name: String(row?.name || 'Isla sin nombre'),
      target,
      instances,
      fillPct,
      shortfall,
      gridPct: numeric(row?.gridPct),
      placementDiagnostics: row?.placementDiagnostics && typeof row.placementDiagnostics === 'object' ? {
        candidateAttempts: numeric(row.placementDiagnostics.candidateAttempts),
        candidateGridCells: numeric(row.placementDiagnostics.candidateGridCells),
        attemptLimit: numeric(row.placementDiagnostics.attemptLimit),
        attemptLimitReached: row.placementDiagnostics.attemptLimitReached === true,
        rejectionCounts: Object.fromEntries(Object.entries(row.placementDiagnostics.rejectionCounts || {})
          .map(([key, value]) => [String(key), numeric(value)])
          .filter(([, value]) => value !== null))
      } : null,
      batches: numeric(row?.batches),
      activeAtCapture: row?.active === true
    };
  });
  const measured = islands.filter(row => row.target !== null && row.target > 0 && row.instances !== null);
  const totalTarget = measured.reduce((sum, row) => sum + row.target, 0);
  const totalInstances = measured.reduce((sum, row) => sum + row.instances, 0);
  const underTarget = measured.filter(row => row.shortfall > 0);
  const rejectionTotals = Object.create(null);
  for (const row of underTarget) {
    for (const [reason, count] of Object.entries(row.placementDiagnostics?.rejectionCounts || {})) {
      rejectionTotals[reason] = (rejectionTotals[reason] || 0) + count;
    }
  }
  const minFillPct = measured.length
    ? Number(Math.min(...measured.map(row => row.fillPct ?? 0)).toFixed(1)) : null;
  const aggregateFillPct = totalTarget > 0
    ? Number((totalInstances / totalTarget * 100).toFixed(1)) : null;
  const state = measured.length !== expectedIslands
    ? 'incomplete-data'
    : underTarget.length ? 'measured-under-target' : 'target-reached';
  return {
    state,
    expectedIslands,
    measuredIslands: measured.length,
    aggregateFillPct,
    minFillPct,
    totalTarget,
    totalInstances,
    totalShortfall: underTarget.reduce((sum, row) => sum + (row.shortfall || 0), 0),
    underTargetIslandCount: underTarget.length,
    underTargetIslands: underTarget,
    rejectionTotals,
    islands
  };
}
