import Link from "next/link";
import { cx } from "@/lib/api";

/**
 * ProRouter brand mark — geometric routing symbol in controlled Cobalt accent.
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
          rx="7"
          className="fill-accent transition-colors duration-150 group-hover:fill-accent2"
        />
        <g stroke="var(--color-accent-ink)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M11 23V9" />
          <path d="M11 9h5.2a4.3 4.3 0 0 1 0 8.6H11" />
          <circle cx="21.5" cy="21.5" r="2" fill="var(--color-accent-ink)" stroke="none" />
        </g>
      </svg>
      {wordmark && (
        <span className="text-[15px] font-semibold tracking-tight text-fg">
          Pro<span className="font-normal text-mut">Router</span>
        </span>
      )}
    </Link>
  );
}
