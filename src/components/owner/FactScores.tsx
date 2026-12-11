import { formatPercent } from './format';

interface FactScoresProps {
  importance: number;
  confidence: number;
  useCount?: number;
}

export function FactScores({ importance, confidence, useCount }: FactScoresProps) {
  return (
    <div className="score-row" aria-label="Fact scores">
      <span className="score-chip">
        Importance <strong>{importance}/5</strong>
      </span>
      <span className="score-chip">
        Confidence <strong>{formatPercent(confidence)}</strong>
      </span>
      {useCount !== undefined ? (
        <span className="score-chip">
          Used <strong>{useCount}×</strong>
        </span>
      ) : null}
    </div>
  );
}
