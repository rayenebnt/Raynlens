// What « Userscripts », the free Safari app that runs the iPhone's script, lends it, as the other apps of its kind do: a place of its own to
// keep things, which no page can read; and requests no page can see, nor what a site has left at work in the browser.

interface Answer {
  status: number;
  response?: unknown;
  responseText?: string;
}
interface Request {
  method: 'GET' | 'POST';
  url: string;
  headers: Record<string, string>;
  data?: string | Blob;
  responseType?: 'arraybuffer';
  timeout: number;
  /** Without the visitor's cookies. */
  anonymous: true;
  onload(answer: Answer): void;
  onerror(): void;
  ontimeout(): void;
  onabort(): void;
}
declare const GM: {
  getValue(name: string, otherwise: unknown): Promise<unknown>;
  setValue(name: string, value: unknown): Promise<unknown>;
  deleteValue(name: string): Promise<unknown>;
  xmlHttpRequest(request: Request): unknown;
};

/** What the script keeps, from one page and one site to the next: the team's code (`dev`), the last one the server refused (`gone`), the
 *  language of the Raynlens site (`lang`), the lots read of each of Copart's lists (`lists`: ../extension/cp.ts CpLists), until when each
 *  house's photo server is left alone (`pause`), and what Copart's live page has to say (`frame`: live.ts). Of dubizzle and YallaMotor (ads.ts):
 *  the pages opened lately, the one just asked for, until when each is left alone and how far apart its pages come since
 *  (../extension/gather.ts). None of it is ever sent. */
export type Kept = 'dev' | 'gone' | 'lang' | 'lists' | 'pause' | 'frame' | 'opened' | 'asked' | 'rests' | 'paces';
export const kept = async (name: Kept): Promise<unknown> => GM.getValue(name, null);
export const keep = async (name: Kept, value: unknown): Promise<void> => void (await GM.setValue(name, value));
export const drop = async (name: Kept): Promise<void> => void (await GM.deleteValue(name));

/** An answer: its status, what it says, and the photo it brings when one was asked for. */
export interface Said {
  status: number;
  text: string;
  photo: Blob | null;
}
const TIMEOUT_MS = 20_000;

/** The bytes of an answer, in whichever of these the app gives them. */
function photoIn(v: unknown): Blob | null {
  const kind = Object.prototype.toString.call(v);
  if (kind === '[object Blob]') return v as Blob;
  return kind === '[object ArrayBuffer]' || ArrayBuffer.isView(v) ? new Blob([v as ArrayBuffer]) : null;
}

/** Asks an address, with `data` to send if there are any; null when no answer comes. */
export function ask(
  url: string,
  { data, headers = {}, photo = false, timeout = TIMEOUT_MS }: { data?: string | Blob; headers?: Record<string, string>; photo?: boolean; timeout?: number } = {},
): Promise<Said | null> {
  return new Promise((done) => {
    const none = () => done(null);
    const got = (a: Answer) => done(a.status ? { status: a.status, text: photo ? '' : String(a.responseText ?? a.response ?? ''), photo: photo ? photoIn(a.response) : null } : null);
    // Should the app say nothing of it at all.
    setTimeout(none, timeout + 5_000);
    try {
      const sent = GM.xmlHttpRequest({
        method: data === undefined ? 'GET' : 'POST',
        url,
        headers,
        ...(data === undefined ? {} : { data }),
        ...(photo ? { responseType: 'arraybuffer' as const } : {}),
        timeout,
        anonymous: true,
        onload: got,
        onerror: none,
        ontimeout: none,
        onabort: none,
      });
      // Its last versions give a promise too, which fails with the request.
      Promise.resolve(sent).catch(none);
    } catch {
      none();
    }
  });
}
