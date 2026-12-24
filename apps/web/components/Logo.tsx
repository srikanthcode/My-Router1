import Link from "next/link";
import { cx } from "@/lib/api";

/**
 * ProRouter brand mark — geometric P+R routing symbol in Cobalt brand accent.
 */
export function Logo({
  size = 26,
  href = "/",
  className,
  wordmark = true,
}: {
  size?: number;
  href?: string;
  className?: string;
  wordmark?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cx("group inline-flex cursor-pointer items-center gap-2.5", className)}
      aria-label="ProRouter home"
    >
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
        <rect
          width="32"
          height="32"
          rx="8"
          className="fill-accent transition-colors duration-150 group-hover:fill-accent2"
        />
        <rect
          x="0.75"
          y="0.75"
          width="30.5"
          height="30.5"
          rx="7.25"
          stroke="#FFFFFF"
          strokeOpacity="0.16"
          strokeWidth="1.5"
        />
        <g stroke="var(--color-accent-ink)" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M10 23.5V8.5h5.8a4.6 4.6 0 0 1 0 9.2H10" />
          <path d="M16 17.9l4.2 3.6" />
        </g>
        <circle cx="22" cy="23" r="2.35" fill="var(--color-accent-ink)" />
      </svg>
      {wordmark && (
        <span className="text-[15px] font-semibold tracking-tight text-fg">
          Pro<span className="font-normal text-mut">Router</span>
        </span>
      )}
    </Link>
  );
}
