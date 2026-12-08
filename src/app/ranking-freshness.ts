export const freshnessColor = (lastUpdated: Date, now: number): string => {
  const days = (now - lastUpdated.getTime()) / (1000 * 3600 * 24);
  if (days <= 2) return "var(--status-green)";
  if (days <= 7) return "var(--status-orange)";
  return "var(--status-red)";
};
