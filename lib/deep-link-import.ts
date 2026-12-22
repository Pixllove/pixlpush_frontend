/** A link someone can open: a scheme (myapp:, https:) and no spaces. Same rule as the server. */
export const isDeepLink = (value: string) => /^[a-z][a-z0-9+.-]*:\S+$/i.test(value.trim());

/**
 * Rows of a pasted list or uploaded .txt/.csv file: "link" or "name,link" (also "link,name" or tab separated).
 * A header row ("Name,URL") and empty lines are skipped. Lines without a link are returned so they can be counted.
 */
export function parseDeepLinks(text: string): Array<{ url: string; name: string | null }> {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const cut = line.search(/[,\t;]/);
      if (cut < 0) return { url: line, name: null };
      const [a, b] = [line.slice(0, cut), line.slice(cut + 1)].map((s) => s.trim().replace(/^"|"$/g, ""));
      return isDeepLink(a) && !isDeepLink(b) ? { url: a, name: b || null } : { url: b, name: a || null };
    })
    .filter((row, i) => !(i === 0 && /^url$/i.test(row.url) && !isDeepLink(row.url)));
}
