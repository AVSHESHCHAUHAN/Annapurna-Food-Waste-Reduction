/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "true" in pull-request previews: everything runs on test data. */
  readonly VITE_DEMO_MODE?: string;
  /** Our server, e.g. https://api.annapurna.my.id. Not secret. */
  readonly VITE_API_URL?: string;
}
