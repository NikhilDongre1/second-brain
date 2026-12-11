interface PaginationProps {
  offset: number;
  limit: number;
  count: number;
  total: number;
  disabled?: boolean;
  onOffsetChange: (offset: number) => void;
}

export function Pagination({
  offset,
  limit,
  count,
  total,
  disabled = false,
  onOffsetChange,
}: PaginationProps) {
  if (total === 0) {
    return null;
  }

  const from = offset + 1;
  const to = offset + count;
  const hasPrevious = offset > 0;
  const hasNext = offset + count < total;

  return (
    <div className="pagination">
      <p className="pagination-status">
        Showing {from}–{to} of {total}
      </p>
      <div className="pagination-actions">
        <button
          type="button"
          className="button-pearl"
          disabled={disabled || !hasPrevious}
          onClick={() => onOffsetChange(Math.max(0, offset - limit))}
        >
          Previous
        </button>
        <button
          type="button"
          className="button-pearl"
          disabled={disabled || !hasNext}
          onClick={() => onOffsetChange(offset + limit)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
