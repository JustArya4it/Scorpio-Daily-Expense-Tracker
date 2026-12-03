/// <reference types="vite/client" />

declare const __APP_VERSION__: string;
declare const __APP_BUILD_NUMBER__: string;
declare const __APP_COMMIT_HASH__: string;
declare const __APP_BUILD_DATE__: string;

interface ImportMetaEnv {
  readonly VITE_GOOGLE_WEB_CLIENT_ID: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
