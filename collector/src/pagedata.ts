/** The data a page streams to the browser (Next.js), in one piece: its `self.__next_f.push([1, "…"])` chunks. */
export function streamOf(html: string): string {
  let out = '';
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) {
    try {
      out += JSON.parse(m[1] ?? '""') as string;
    } catch {
      // Not a chunk of text.
    }
  }
  return out;
}

/** The JSON object that starts at `at`, or null. */
export function objectAt(text: string, at: number): unknown {
  let depth = 0;
  let inString = false;
  for (let i = at; i < text.length; i += 1) {
    const c = text[i];
    if (inString) {
      if (c === '\\') i += 1;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === '{') depth += 1;
    else if (c === '}') {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(at, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}
