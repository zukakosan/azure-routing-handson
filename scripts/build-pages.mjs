import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, extname, isAbsolute, join, posix, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import MarkdownIt from "markdown-it";
import GithubSlugger from "github-slugger";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const home = "site/home.md";
const sources = [home, ...readdirSync(join(root, "lab-guide")).filter((name) => name.endsWith(".md"))
  .sort().map((name) => `lab-guide/${name}`)];
const downloads = ["lab-guide/scripts/inject-fault.ps1", "lab-guide/scripts/restore-connectivity.ps1"];
const media = ["lab-guide/azure-network-review.mp4"];
const outputName = (source) => source === home ? "index.html" : source.replace(/\.md$/, ".html");
const escape = (text) => String(text).replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function renderDocument(markdown, source) {
  const md = new MarkdownIt({ html: true });
  const slugger = new GithubSlugger();
  const tasks = [];
  const toc = [];
  let title = source;

  const fence = md.renderer.rules.fence;
  md.renderer.rules.fence = (tokens, i, options, env, renderer) => {
    const html = fence(tokens, i, options, env, renderer);
    if (!["powershell", "kusto", "prompt"].includes(tokens[i].info.trim().split(/\s+/)[0])) return html;
    return `<div class="copyable-code"><div class="code-toolbar"><button type="button" class="copy-code" hidden aria-label="コードをコピー">コピー</button><span class="copy-status" role="status" aria-live="polite"></span></div>${html}</div>\n`;
  };

  md.core.ruler.after("inline", "lab-controls", ({ tokens }) => {
    const lists = [];
    const occurrences = new Map();
    let heading = "";
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (token.type === "heading_open") {
        const text = tokens[i + 1].children.map((child) => child.content).join("");
        heading = slugger.slug(text);
        token.attrSet("id", heading);
        if (token.tag === "h1" && title === source) title = text;
        if (token.tag === "h2" || token.tag === "h3") toc.push({ id: heading, text });
      } else if (token.type === "blockquote_open") {
        const inline = tokens[i + 2];
        const marker = /^\[!(WARNING|IMPORTANT|NOTE)\]$/.exec(inline?.content || "");
        if (marker) {
          token.attrJoin("class", `callout callout-${marker[1].toLowerCase()}`);
          tokens[i + 1].attrJoin("class", "callout-label");
          inline.content = { WARNING: "注意", IMPORTANT: "進め方", NOTE: "補足" }[marker[1]];
          inline.children[0].content = inline.content;
        }
      } else if (token.type === "ordered_list_open" || token.type === "bullet_list_open") {
        lists.push({ ordered: token.type === "ordered_list_open" });
      } else if (token.type === "ordered_list_close" || token.type === "bullet_list_close") {
        lists.pop();
      } else if (token.type === "list_item_open") {
        const list = lists.at(-1);
        const paragraph = tokens[i + 1];
        const inline = tokens[i + 2];
        const explicit = inline?.type === "inline" && /^\[([ xX])\]\s+/.exec(inline.content);
        if (!list?.ordered && !explicit) continue;
        if (paragraph?.type !== "paragraph_open" || inline?.type !== "inline") {
          throw new Error(`${source}: checkbox step must begin with text`);
        }
        if (explicit) {
          inline.content = inline.content.slice(explicit[0].length);
          inline.children[0].content = inline.children[0].content.slice(explicit[0].length);
        }
        // Content and heading, rather than list position, keep unrelated edits from shifting progress.
        const signature = `${source}\n${heading}\n${inline.content}`;
        const occurrence = occurrences.get(signature) || 0;
        occurrences.set(signature, occurrence + 1);
        const id = createHash("sha256").update(`${signature}\n${occurrence}`).digest("hex").slice(0, 20);
        const task = { id, checked: Boolean(explicit && explicit[1].toLowerCase() === "x") };
        tasks.push(task);
        token.attrJoin("class", "task-list-item");
        token.meta = { task };
        paragraph.meta = { task };
        tokens[i + 3].meta = { task };
      }
    }
  });

  md.renderer.rules.list_item_open = (tokens, i, options, env, renderer) => {
    const task = tokens[i].meta?.task;
    return renderer.renderToken(tokens, i, options) + (task
      ? `<input type="checkbox" id="task-${task.id}" data-task-id="${task.id}" disabled${task.checked ? " checked" : ""}>`
      : "");
  };
  for (const [type, opening] of [["paragraph_open", true], ["paragraph_close", false]]) {
    md.renderer.rules[type] = (tokens, i, options, env, renderer) => {
      const task = tokens[i].meta?.task;
      const tag = task ? opening ? `<label class="task-label" for="task-${task.id}">` : "</label>" : "";
      const paragraph = renderer.renderToken(tokens, i, options);
      return opening ? paragraph + tag : tag + paragraph;
    };
  }
  md.renderer.rules.link_open = (tokens, i, options, env, renderer) => {
    const token = tokens[i];
    const href = token.attrGet("href");
    if (href && !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(href)) {
      const url = new URL(href, `https://lab.invalid/${source}`);
      let target = decodeURIComponent(url.pathname.slice(1));
      if (target === "lab-guide/" || target === "Azure-Networking-Lab-Guide.md") target = home;
      if (!sources.includes(target) && !downloads.includes(target) && !media.includes(target)) throw new Error(`${source}: unknown local link ${href}`);
      token.attrSet("href", posix.relative(posix.dirname(outputName(source)), outputName(target)) + url.search + url.hash);
      if (downloads.includes(target)) token.attrSet("download", posix.basename(target));
    }
    return renderer.renderToken(tokens, i, options);
  };
  const image = md.renderer.rules.image;
  md.renderer.rules.image = (tokens, i, options, env, renderer) => {
    const token = tokens[i];
    const src = token.attrGet("src");
    if (src && !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(src)) {
      const url = new URL(src, `https://lab.invalid/${source}`);
      const file = resolve(root, decodeURIComponent(url.pathname.slice(1)));
      const path = relative(root, file);
      const mime = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml" }[extname(file).toLowerCase()];
      if (path.startsWith("..") || isAbsolute(path) || !mime) throw new Error(`${source}: unsupported local image ${src}`);
      token.attrSet("src", `data:${mime};base64,${readFileSync(file).toString("base64")}`);
    }
    return image(tokens, i, options, env, renderer);
  };
  const html = md.render(markdown);
  return { source, output: outputName(source), title, html, tasks, toc };
}

export function buildSite(destination = join(root, "_site")) {
  const pages = sources.map((source) => {
    const page = renderDocument(readFileSync(join(root, source), "utf8"), source);
    return source === home ? { ...page, title: "ホーム" } : page;
  });
  for (const source of [...downloads, ...media]) {
    const target = join(destination, source);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(root, source), target);
  }
  const template = readFileSync(join(root, "site", "template.html"), "utf8");
  const styles = readFileSync(join(root, "site", "styles.css"), "utf8");
  const script = ["progress.js", "ui.js"].map((name) => readFileSync(join(root, "site", name), "utf8")).join("\n");
  for (const page of pages) {
    const relative = (target) => posix.relative(posix.dirname(page.output), target);
    const config = {
      current: page.source,
      home: relative("index.html"),
      pages: pages.map(({ source, tasks }) => ({ source, tasks })),
    };
    const nav = pages.map((p) => `<li><a href="${escape(relative(p.output))}"${p === page ? ' aria-current="page"' : ""}>${escape(p.title)}<span class="part-progress" data-progress-page="${escape(p.source)}">${p.tasks.length ? `0 / ${p.tasks.length}` : "—"}</span></a></li>`).join("\n");
    const toc = page.source !== home && page.toc.length ? `<details class="toc"><summary>このパートの目次</summary><ul>${page.toc.map((h) => `<li><a href="#${escape(h.id)}">${escape(h.text)}</a></li>`).join("")}</ul></details>` : "";
    const replacements = {
      TITLE: escape(page.title),
      PAGECLASS: page.source === home ? "home-page" : "",
      STYLE: styles,
      SCRIPT: script,
      NAV: nav,
      TOC: toc,
      HOME: escape(relative("index.html")),
      CONTENT: page.html,
      CONFIG: JSON.stringify(config).replace(/</g, "\\u003c"),
    };
    const html = template.replace(/\{\{([A-Z]+)\}\}/g, (_, key) => {
      if (!(key in replacements)) throw new Error(`Unknown template slot: ${key}`);
      return replacements[key];
    });
    const target = join(destination, page.output);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, html);
  }
  writeFileSync(join(destination, ".nojekyll"), "");
  return pages;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const pages = buildSite();
  console.log(`Built ${pages.length} participant pages with ${pages.reduce((n, p) => n + p.tasks.length, 0)} checkboxes into _site.`);
}
