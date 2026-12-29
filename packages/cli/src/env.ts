/** A setting from the environment. Projects from before 0.3 have it with an underscore in the name. */
export const setting = (name: string): string | undefined =>
  process.env[`GOLDENFLOWS_${name}`] ?? process.env[`GOLDEN_FLOWS_${name}`];
