/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  readonly VITE_AUTH_CSRF_COOKIE_NAME?: string;
  readonly VITE_BASE_PATH?: string;
  readonly VITE_STAFF_APP_URL?: string;
  readonly VITE_AVAILABLE_DATES_ENABLED?: string;
  readonly VITE_MAP_QUERY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
