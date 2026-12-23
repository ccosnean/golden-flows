import type { ReactNode } from "react";
import { OutsideIcon } from "./icons.tsx";

/** A link that leaves the site. */
export function Outside({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="rounded underline underline-offset-2"
    >
      {children}
    </a>
  );
}

/** Where a pull request is reviewed. */
export function ReviewLink({ url, short = false }: { url: string; short?: boolean }) {
  const text = new URL(url).hostname === "github.com" ? "Open on GitHub" : "Open the review";
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      aria-label={text}
      title={text}
      className={short ? "control px-2.5" : "control"}
    >
      {!short && text} <OutsideIcon />
    </a>
  );
}
