import { ChevronDown, ChevronsUpDown, ChevronUp } from 'lucide-react';

export default function SortableTh({ label, sortKey, sort, onSort, className = '', hint = '' }) {
  const active = sort?.key === sortKey;
  const direction = active ? sort.direction : null;
  const ariaSort =
    direction === 'asc' ? 'ascending' : direction === 'desc' ? 'descending' : 'none';
  const thClassName = ['sortable', className, active ? 'sorted' : ''].filter(Boolean).join(' ');

  return (
    <th className={thClassName} aria-sort={ariaSort}>
      <button
        type="button"
        className="sort-btn"
        onClick={() => onSort(sortKey)}
        title={hint || undefined}
      >
        <span>{label}</span>
        {active ? (
          direction === 'asc' ? (
            <ChevronUp size={13} className="sort-icon active" />
          ) : (
            <ChevronDown size={13} className="sort-icon active" />
          )
        ) : (
          <ChevronsUpDown size={13} className="sort-icon" />
        )}
      </button>
    </th>
  );
}
