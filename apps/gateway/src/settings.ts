/** What the function has to know about where it runs. */
export interface Settings {
  readonly title: string;
  readonly project: string;
  readonly bucket: string;
  readonly region: string;
  readonly loginPolicy: string;
}

/** What the sign-in page has to know. All of it is public. */
export interface LoginSettings {
  readonly web: { readonly apiKey: string; readonly authDomain: string };
  /** Where the Auth emulator is, for tests. */
  readonly emulator?: string;
}
