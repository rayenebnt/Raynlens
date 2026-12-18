/**
 * The Raynlens server the browser extension reads, as `npm run build:ext` writes it in (RAYNLENS_SERVER), ending with a
 * slash. Absent from the site, which learns its server from the page itself (lib/snapshot.ts), and from an extension
 * built without one: it then reads the data it carries.
 */
declare const __RAYNLENS_SERVER__: string | undefined;
/** The proposal of the extension box's sum to build, until one is chosen. */
declare const __SUM_PROPOSAL__: string | undefined;
