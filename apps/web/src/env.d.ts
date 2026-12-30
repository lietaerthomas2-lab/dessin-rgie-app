/** Remplacé par esbuild au moment du build (true = version de production). */
declare const __PROD__: boolean;

declare module '*.css';
/** Identifiant (horodatage) du build, le même que celui du cache du service worker. */
declare const __BUILD__: string;
