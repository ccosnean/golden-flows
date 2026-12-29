import type { ErrorComponentProps } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { DataError } from "../data.ts";

export function Loading() {
  return (
    <p role="status" className="p-10 text-center text-quiet">
      Loading the flows…
    </p>
  );
}

function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-xl px-6 py-20">
      <title>{title}</title>
      <h1 className="font-semibold text-2xl">{title}</h1>
      <div className="mt-3 space-y-4 text-quiet">{children}</div>
    </div>
  );
}

export function Failed({ error }: ErrorComponentProps) {
  const known = error instanceof DataError ? error : undefined;
  return (
    <Message title={known?.title ?? "This page failed"}>
      <p>{error instanceof Error ? error.message : String(error)}</p>
      {known !== undefined && known.details.length > 0 && (
        <ul className="overflow-x-auto rounded-lg bg-sheet p-4 font-mono text-ink text-sm">
          {known.details.map((detail) => (
            <li key={detail}>{detail}</li>
          ))}
        </ul>
      )}
      <p className="flex gap-2">
        <button type="button" className="control text-ink" onClick={() => location.reload()}>
          Try again
        </button>
        {location.hash.startsWith("#/pull-") && (
          <a className="control text-ink" href="#/">
            Back to the current flows
          </a>
        )}
      </p>
    </Message>
  );
}

export function NotFound() {
  return (
    <Message title="This doesn’t exist">
      <p>The address may be wrong, or it never made it to this project.</p>
      <a className="control text-ink" href="#/">
        See all flows
      </a>
    </Message>
  );
}
