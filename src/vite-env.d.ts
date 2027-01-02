/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_COMPARE_E2E_MAX_PINS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
