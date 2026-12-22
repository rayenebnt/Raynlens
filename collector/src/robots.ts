/**
 * Whether a site's robots.txt lets any robot read a path: of the rules for every robot ("User-agent: *") that match it, the
 * longest decides, and Allow when two are as long (RFC 9309). No rule: the path is open.
 */
export function robotsAllow(text: string, path: string): boolean {
  let ours = false;
  let inRules = false;
  let best = { length: -1, allow: true };
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(user-agent|allow|disallow)\s*:\s*([^#]*)/i.exec(line);
    if (!m) continue;
    const field = m[1]!.toLowerCase();
    const value = m[2]!.trim();
    if (field === 'user-agent') {
      // Agents named one after the other share the rules that follow them.
      ours = (inRules ? false : ours) || value === '*';
      inRules = false;
      continue;
    }
    inRules = true;
    if (!ours || !value) continue;
    const allow = field === 'allow';
    const longer = value.length > best.length || (value.length === best.length && allow);
    if (longer && matches(value, path)) best = { length: value.length, allow };
  }
  return best.allow;
}

/** A rule's path begins the path asked for; "*" stands for any characters, and a "$" at its end for the end of the path. */
function matches(rule: string, path: string): boolean {
  const end = rule.endsWith('$');
  const parts = (end ? rule.slice(0, -1) : rule).split('*').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`^${parts.join('.*')}${end ? '$' : ''}`).test(path);
}
