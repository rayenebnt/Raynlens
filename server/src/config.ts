import { fileURLToPath } from 'node:url';

/** A positive number from the environment, or the default. */
function num(name: string, fallback: number): number {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/**
 * Settings of the server, each from the environment variable named beside it. The collection itself takes the collector's
 * settings (../collector/src/config.ts): its database, its pace, the name it gives the sites.
 */
export const config = {
  /** PORT: the port the server listens on. */
  port: num('PORT', 8787),
  /** HOST: the address it listens on. 127.0.0.1 keeps it to this machine; behind a reverse proxy or alone online, 0.0.0.0. */
  host: process.env.HOST ?? '127.0.0.1',
  /** SITE_DIR: the built site (npm run build in ../prototype). */
  siteDir: process.env.SITE_DIR ?? here('../../prototype/dist'),
  /** PHOTO_DIR: the lots' photos, each kept once at the site's shape. */
  photoDir: process.env.PHOTO_DIR ?? here('../../collector/data/photos/live'),
  /** COLLECT=0: serve what the database holds without reading the sites (for a demonstration, or a second server). */
  collect: process.env.COLLECT !== '0',
};
