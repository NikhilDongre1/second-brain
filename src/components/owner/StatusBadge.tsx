import { statusLabel, visibilityLabel } from './format';
import type { FactStatus, FactVisibility } from './types';

export function StatusBadge({ status }: { status: FactStatus }) {
  return (
    <span className="badge" data-tone={status}>
      {statusLabel(status)}
    </span>
  );
}

export function VisibilityBadge({ visibility }: { visibility: FactVisibility }) {
  return (
    <span className="badge" data-tone={visibility}>
      {visibilityLabel(visibility)}
    </span>
  );
}
