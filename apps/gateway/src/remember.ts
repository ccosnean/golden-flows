export interface Remembered<T> {
  (): Promise<T>;
  /** The next answer is a new one. */
  forget(): void;
}

/** Asks `load` again only when its last answer is older than `ms`. A failure isn't remembered. */
export function remember<T>(ms: number, load: () => Promise<T>): Remembered<T> {
  let known: { readonly at: number; readonly answer: Promise<T> } | undefined;
  const ask = (): Promise<T> => {
    if (known === undefined || Date.now() - known.at > ms) {
      const asked = { at: Date.now(), answer: load() };
      known = asked;
      asked.answer.catch(() => {
        if (known === asked) known = undefined;
      });
    }
    return known.answer;
  };
  return Object.assign(ask, {
    forget: () => {
      known = undefined;
    },
  });
}
