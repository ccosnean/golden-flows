/** Whether a name fits one of the patterns. A `*` stands for any text, slashes too. */
export function fits(name: string, patterns: readonly string[]): boolean {
  return patterns.some((pattern) => {
    const [start = "", ...rest] = pattern.split("*");
    const end = rest.pop();
    if (end === undefined) return name === pattern;
    if (!name.startsWith(start)) return false;
    // Each part right after the one before is enough, so no name can make this slow.
    let at = start.length;
    for (const part of rest) {
      const found = name.indexOf(part, at);
      if (found < 0) return false;
      at = found + part.length;
    }
    return name.length - end.length >= at && name.endsWith(end);
  });
}
