/**
 * The Raynlens server the browser extension reads, as `npm run build:ext` writes it in (RAYNLENS_SERVER), ending with a
 * slash. Absent from the site, which learns its server from the page itself (lib/snapshot.ts), and from an extension
 * built without one: it then reads the data it carries.
 */
declare const __RAYNLENS_SERVER__: string | undefined;

/**
 * The access code of that server (RAYNLENS_KEY at `npm run build:ext`), which the extension sends with its requests. Absent
 * from the site: the server keeps the code typed in the site in a cookie.
 */
declare const __RAYNLENS_KEY__: string | undefined;
