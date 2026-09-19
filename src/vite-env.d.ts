/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Where the match relay answers. Unset, the page falls back to its own origin. */
  readonly VITE_RELAY_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
