import { config } from './config.ts';
import { getJson, getText } from './http.ts';
import type { RawDetail, RawList } from './types.ts';

interface NextPage {
  pageProps?: {
    fallback?: { detailsData?: RawDetail };
    notFound?: boolean;
    __N_REDIRECT?: string;
  };
}

/**
 * Reads Emirates Auction the way its own web pages do:
 * - the list of vehicles from the site's public API (one request for every lot);
 * - the page data of a lot (the JSON the site loads when you open a car).
 */
export function createClient(deviceId: string) {
  // The page data lives under the id of the site's current version; it changes when they deploy.
  let buildId: string | null = null;
  let buildIdAt = 0;

  const apiHeaders = { Lang: 'en', Source: 'web', DeviceId: deviceId };

  async function readBuildId(): Promise<string> {
    const { data } = await getText(`${config.siteBase}/`);
    const m = data ? /"buildId":"([^"]+)"/.exec(data) : null;
    if (!m || !m[1]) throw new Error("the site's version id was not found on its home page");
    buildIdAt = Date.now();
    return m[1];
  }

  return {
    /** Every vehicle lot open on the site, with its current price, bids and end. */
    async list(): Promise<RawList> {
      const { data } = await getJson<RawList>(`${config.apiBase}/api/Vehicles`, { method: 'POST', body: {}, headers: apiHeaders });
      if (!data || !Array.isArray(data.Data)) throw new Error('the list of vehicles came back in an unexpected shape');
      return data;
    },

    /** The page data of a lot, or null when the lot has no page any more. */
    async detail(id: number): Promise<RawDetail | null> {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        buildId ??= await readBuildId();
        const url = `${config.siteBase}/_next/data/${buildId}/auctions/vehicles/${id}/${config.vehicles}.json`;
        const { status, data } = await getJson<NextPage>(url, { headers: { 'x-nextjs-data': '1' } });
        if (status === 404) {
          // Either the site has a new version, or the lot is gone. Read the version again, at most every 10 minutes.
          if (Date.now() - buildIdAt < 600_000) return null;
          buildId = null;
          continue;
        }
        const page = data?.pageProps;
        if (!page || page.notFound || page.__N_REDIRECT) return null;
        const details = page.fallback?.detailsData;
        return details?.Data && typeof details.Data.Id === 'number' ? details : null;
      }
      return null;
    },
  };
}
