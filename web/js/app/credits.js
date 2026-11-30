// The About and credits view of the help dialog. Pure strings, no DOM, so node can import it (dev/launch.cases.js).
import { SITE, siteHost } from "../site.js";
import { FONT } from "../theme.js";

export const DISCLAIMER =
  "An unofficial, non-commercial fan project, not affiliated with or endorsed by the Tolkien Estate, Middle-earth Enterprises, Warner Bros., New Line Cinema or Amazon.";

export const FAITH_FALLBACK =
  "The faith lenses are derived from the 2020 U.S. Religion Census (© 2022 ASARB), used under the ARDA terms, which ask for credit to the Association of Statisticians of American Religious Bodies and the Association of Religion Data Archives.";

const FAITH_SOURCE = "usrc_2020";

export function escapeHTML(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** Each distinct non-empty publisher once, in order of first appearance. */
export function publishers(sources) {
  return [...new Set((sources || []).map((s) => s?.publisher).filter(Boolean))];
}

/** The first family of each face the site draws with (display, text, wordmark, runic), and where its licence ships. */
export function faces(font = FONT) {
  return [font.display, font.text, font.wordmark, font.runic].map((list) => {
    const family = list.split(",")[0].trim().replace(/^["']|["']$/g, "");
    return { family, licence: `fonts/${family.toLowerCase().replace(/\s+/g, "-")}/OFL.txt` };
  });
}

const link = (href, label) => `<a href="${escapeHTML(href)}" target="_blank" rel="noopener">${escapeHTML(label)}</a>`;

function joined(names) {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export function creditsHTML({ sources = [], site = SITE, font = FONT } = {}) {
  const names = publishers(sources);
  const faith = sources.find((s) => s?.id === FAITH_SOURCE)?.license || FAITH_FALLBACK;
  const lettering = faces(font);
  const data = sources.length
    ? `<p>Every number comes from ${sources.length} public sources, published by:</p>
      <ul>${names.map((n) => `<li>${escapeHTML(n)}</li>`).join("")}</ul>
      <p>${escapeHTML(faith)}</p>
      <p>The Almanac lists every source, with the address, date and size of each file it drew on.</p>`
    : `<p>${escapeHTML(FAITH_FALLBACK)}</p>`;
  return `<h2 id="help-about-title" tabindex="-1">About and credits</h2>
    <p>${escapeHTML(site.name)} draws the real lower 48 states, and the public data behind them, as a hex map of legend: realms made of whole states, and lands, cities, rivers and wonders whose new names each come with a stated reason. Every number is real and unchanged, and the Names button in the top bar brings back the real names.</p>
    <h3>Built on usaciv</h3>
    <p>This site is built on ${link(site.upstream, "usaciv")} by Andrej Karpathy, under the MIT licence; his copyright notice is kept beside ours. Our source code is at ${link(site.source, siteHost(site.source))}, also under the MIT licence.</p>
    <h3>Data</h3>
    ${data}
    <h3>Lettering</h3>
    <p>${escapeHTML(joined(lettering.map((f) => f.family)))} are used under the SIL Open Font License. Each licence ships beside its font: ${lettering.map((f) => link(f.licence, f.family)).join(", ")}.</p>
    <h3>Terms</h3>
    <p>${escapeHTML(DISCLAIMER)} It is free, with no ads. All artwork is original and drawn in code.</p>`;
}
