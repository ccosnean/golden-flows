import { useState } from "react";
import { lettersWork, type ShortcutGroup, setLettersWork, useShortcuts } from "../shortcuts.ts";
import { CloseIcon } from "./icons.tsx";
import { Key } from "./key.tsx";
import { Modal } from "./modal.tsx";

/** The keys that work on the page it was opened from. */
export function Help({
  groups,
  onClose,
}: {
  groups: readonly ShortcutGroup[];
  onClose: () => void;
}) {
  const [on, setOn] = useState(lettersWork);
  useShortcuts("Help", [{ keys: ["Escape"], does: "Close", run: onClose }], { modal: true });
  return (
    <Modal
      label="Keyboard shortcuts"
      className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-2xl border border-line bg-sheet p-6 text-ink backdrop:bg-black/50"
      onClose={onClose}
    >
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-semibold text-lg">Keyboard shortcuts</h2>
        <button type="button" className="control px-2.5" aria-label="Close" onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      {groups.map(({ title, shortcuts }) => (
        <section key={title} className="mt-5">
          <h3 className="font-medium text-quiet text-sm">{title}</h3>
          <dl className="mt-1">
            {shortcuts.map(({ keys, does }) => (
              <div key={does} className="flex items-center justify-between gap-4 py-1">
                <dt>{does}</dt>
                <dd className="flex gap-1">
                  <span className="sr-only">{keys.join(" or ")}</span>
                  {keys.map((key) => (
                    <Key key={key} name={key} />
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      <label className="mt-6 flex items-center gap-2 border-line border-t pt-4 text-sm">
        <input
          type="checkbox"
          className="accent-ink"
          checked={on}
          onChange={() => {
            setLettersWork(!on);
            setOn(!on);
          }}
        />
        Letters and numbers work as shortcuts
      </label>
    </Modal>
  );
}
