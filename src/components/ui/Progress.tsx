interface ProgressProps {
  value: number;
  max: number;
  color?: string;
  trackClassName?: string;
  heightClassName?: string;
}

export default function Progress({
  value,
  max,
  color = "#2F7E6A",
  trackClassName = "bg-background-200",
  heightClassName = "h-2",
}: ProgressProps) {
  const percent = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      className={`w-full overflow-hidden rounded-full ${trackClassName} ${heightClassName}`}
      role="progressbar"
      aria-valuenow={Math.round(percent)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full rounded-full transition-[width] duration-500 ease-out"
        style={{ width: `${percent}%`, backgroundColor: color }}
      />
    </div>
  );
}