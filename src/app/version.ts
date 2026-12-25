/* Which Admin App this is. vite.config.ts fills it in at build time: the version is in package.json. */
declare const __APP_INFO__: { version: string; commit: string; built: string };

export const APP_INFO = __APP_INFO__;
