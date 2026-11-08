import clsx from "clsx";

export function Skeleton({ className }) {
  return <div className={clsx("skeleton", className)} aria-hidden="true" />;
}

export function SkeletonLines({ lines = 3 }) {
  return (
    <div className="space-y-2.5" role="status" aria-label="Loading">
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={clsx("h-3.5", i === lines - 1 ? "w-2/3" : "w-full")} />
      ))}
    </div>
  );
}
