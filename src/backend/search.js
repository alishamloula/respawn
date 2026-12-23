export function searchPattern(value) {
  if (typeof value !== 'string' || value.length > 120) return null;
  const query = value.trim();
  return query ? new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') : null;
}
