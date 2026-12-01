import React from 'react';
import { Star } from 'lucide-react';

interface StarRatingDisplayProps {
  value: number;
  count?: number;
  size?: 'sm' | 'md';
}

export function StarRatingDisplay({
  value,
  count,
  size = 'sm',
}: StarRatingDisplayProps) {
  const iconCls = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  const rounded = Math.round(value);

  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="inline-flex items-center gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((n) => (
          <Star
            key={n}
            className={`${iconCls} ${
              n <= rounded
                ? 'fill-amber-400 text-amber-500'
                : 'fill-slate-100 text-slate-300'
            }`}
          />
        ))}
      </span>
      <span className="font-mono-tabular text-xs font-semibold text-slate-900">
        {value.toFixed(1)}
      </span>
      {typeof count === 'number' && (
        <span className="font-mono-tabular text-xs text-slate-500">
          ({count})
        </span>
      )}
    </span>
  );
}

interface StarRatingInputProps {
  value: number;
  onChange: (nextValue: number) => void;
  label: string;
}

const SCORE_TEXT: Record<number, string> = {
  1: 'Needs Effort',
  2: 'Fair',
  3: 'Good',
  4: 'Very Good',
  5: 'Outstanding',
};

export function StarRatingInput({
  value,
  onChange,
  label,
}: StarRatingInputProps) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="inline-flex items-center gap-1" role="group" aria-label={label}>
        {[1, 2, 3, 4, 5].map((star) => {
          const active = star <= value;
          return (
            <button
              key={star}
              type="button"
              onClick={() => onChange(star)}
              aria-label={`${label}: ${star} out of 5 stars`}
              aria-pressed={star === value}
              className="p-1 rounded hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800 transition-transform active:scale-95"
            >
              <Star
                className={`w-5 h-5 transition-colors ${
                  active
                    ? 'fill-amber-400 text-amber-500'
                    : 'fill-white text-slate-300 hover:text-amber-400'
                }`}
              />
            </button>
          );
        })}
      </div>
      <span className="font-mono-tabular text-xs font-medium text-slate-700 min-w-[92px]">
        {value}/5 · {SCORE_TEXT[value] || ''}
      </span>
    </div>
  );
}
