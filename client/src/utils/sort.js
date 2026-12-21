export function toggleSort(current, key) {
  if (current && current.key === key) {
    return { key, direction: current.direction === 'asc' ? 'desc' : 'asc' };
  }
  return { key, direction: 'asc' };
}

function toComparable(value, type) {
  if (value === null || value === undefined || value === '') return null;
  if (type === 'number') {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  if (type === 'date') {
    const time = typeof value === 'number' ? value : Date.parse(value);
    return Number.isNaN(time) ? null : time;
  }
  return String(value);
}

export function sortRows(rows, sort, columns) {
  if (!sort || !sort.key) return rows;
  const column = columns.find((item) => item.key === sort.key);
  if (!column) return rows;

  const type = column.type || 'string';
  const accessor = column.accessor || ((row) => row[column.key]);
  const direction = sort.direction === 'desc' ? -1 : 1;

  return rows
    .map((row, index) => ({ row, index, value: toComparable(accessor(row), type) }))
    .sort((a, b) => {
      if (a.value === null && b.value === null) return a.index - b.index;
      if (a.value === null) return 1;
      if (b.value === null) return -1;
      const result =
        type === 'string'
          ? a.value.localeCompare(b.value, 'es', { sensitivity: 'base', numeric: true })
          : a.value - b.value;
      return result !== 0 ? result * direction : a.index - b.index;
    })
    .map((item) => item.row);
}
