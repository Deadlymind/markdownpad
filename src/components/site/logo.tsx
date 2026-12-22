import Link from "next/link";
import { cn } from "@/lib/utils";

/** A heading mark, the first thing most people type in Markdown, on a square of legal-pad yellow. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-7 shrink-0", className)}>
      <rect width="32" height="32" rx="8" className="fill-brand" />
      <path d="M13 8.5 10.6 23.5M21.4 8.5 19 23.5M8 13.2h17M7 19h17" fill="none" className="stroke-brand-foreground" strokeWidth="2.7" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link translate="no" href="/" className={cn("flex items-center gap-2 text-[17px] font-semibold tracking-tight", className)}>
      <LogoMark />
      <span>
        Markdown<span className="highlighter">Pad</span>
      </span>
    </Link>
  );
}
