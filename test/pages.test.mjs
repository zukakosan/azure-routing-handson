import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { buildSite, renderDocument } from "../scripts/build-pages.mjs";

test("Cloud Shell scripts select by association, reject unsafe inputs and restore the saved route", (t) => {
  const result = spawnSync("pwsh", ["-NoProfile", "-File", resolve("test", "fault-injection.test.ps1")], { encoding: "utf8" });
  if (result.error?.code === "ENOENT") {
    t.skip("PowerShell is not installed; run this test in an environment with pwsh.");
    return;
  }
  assert.ifError(result.error);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});

test("numbered steps and checkpoints become labeled controls; prose and fenced examples do not", () => {
  const page = renderDocument("# Demo\n\n## Setup\n\n1. First `value`\n2. Second\n\n| A | B |\n|---|---|\n| x | y |\n\n3. Third\n\n- prose\n- [ ] Verify\n- [x] Already done\n\n```text\n1. Not a step\n- [ ] Not a checkpoint\n```", "demo.md");
  assert.equal(page.tasks.length, 5);
  assert.equal(page.tasks.filter((task) => task.checked).length, 1);
  assert.match(page.html, /<ol start="3">/);
  for (const task of page.tasks) {
    assert.ok(page.html.includes(`id="task-${task.id}"`));
    assert.ok(page.html.includes(`for="task-${task.id}"`));
  }
});

test("progress IDs survive insertion of unrelated steps and distinguish repeated instructions", () => {
  const original = renderDocument("# Demo\n\n## Setup\n\n1. Save\n2. Confirm\n3. Save", "demo.md");
  const edited = renderDocument("# Demo\n\n## Setup\n\n1. New step\n2. Save\n3. Confirm\n4. Save", "demo.md");
  assert.deepEqual(original.tasks, edited.tasks.slice(1));
  assert.equal(new Set(original.tasks.map((task) => task.id)).size, 3);
  assert.notEqual(original.tasks[0].id, renderDocument("# Demo\n\n## Setup\n\n1. Save", "other.md").tasks[0].id);
});

test("callouts distinguish warnings, workflow and notes without changing task IDs or code", () => {
  const steps = "# Demo\n\n## Setup\n\n1. Save\n";
  const alerts = [
    "> [!WARNING]\n>\n> **Delete carefully**",
    "> [!IMPORTANT]\n>\n> Continue here",
    "> [!NOTE]\n>\n> Background",
    "> Ordinary quotation",
    "```text\n> [!WARNING]\n```",
  ].join("\n\n");
  const page = renderDocument(steps + "\n" + alerts, "demo.md");
  assert.deepEqual(page.tasks, renderDocument(steps, "demo.md").tasks);
  for (const [type, label] of [["warning", "注意"], ["important", "進め方"], ["note", "補足"]]) {
    assert.match(page.html, new RegExp(`<blockquote class="callout callout-${type}">\\s*<p class="callout-label">${label}</p>`));
  }
  assert.match(page.html, /<strong>Delete carefully<\/strong>/);
  assert.match(page.html, /<blockquote>\s*<p>Ordinary quotation<\/p>/);
  assert.match(page.html, /<code class="language-text">&gt; \[!WARNING\]/);
});

function createThemeHarness({ href = "https://lab.invalid/course/index.html", home = "index.html", dark = false, saved = null, storage = new Map(), failRead = false, failWrite = false } = {}) {
  const key = "aznet-theme:v1:" + new URL(home, href).pathname.replace(/index\.html$/, "");
  if (saved !== null) storage.set(key, saved);
  const attributes = new Map();
  const handlers = new Map();
  const events = new Map();
  const errors = [];
  const toggle = { hidden: true, setAttribute: (name, value) => attributes.set(name, value), addEventListener: (name, handler) => handlers.set(name, handler) };
  const notice = { hidden: true };
  const root = new Map();
  const location = new URL(href);
  let ready;
  const script = readFileSync("site/template.html", "utf8").match(/<script>([\s\S]*?)<\/script>/)[1].replaceAll("{{HOME}}", home);
  runInNewContext(script, {
    URL, URLSearchParams,
    console: { error: (...args) => errors.push(args) },
    document: {
      documentElement: { setAttribute: (name, value) => root.set(name, value), getAttribute: (name) => root.get(name) },
      getElementById: (id) => id === "theme-toggle" ? toggle : notice,
      addEventListener: (_, handler) => { ready = handler; },
    },
    window: {
      location,
      matchMedia: () => ({ matches: dark }),
      addEventListener: (name, handler) => events.set(name, handler),
      history: { replaceState: (_, __, href) => { location.href = href; } },
      localStorage: {
        getItem(name) { if (failRead) throw new Error("Storage blocked"); return storage.get(name) ?? null; },
        setItem(name, value) { if (failWrite) throw new Error("Storage full"); storage.set(name, value); },
      },
    },
  });
  ready();
  return { attributes, handlers, events, errors, toggle, notice, root, location, storage, key };
}

test("theme initializes from a valid URL override, saved choice or OS and reports unreadable preferences", () => {
  for (const [options, expected, failed] of [
    [{}, "light", false],
    [{ dark: true }, "dark", false],
    [{ dark: true, saved: "light" }, "light", false],
    [{ saved: "dark" }, "dark", false],
    [{ href: "https://lab.invalid/course/index.html?scoutTheme=light", saved: "dark" }, "light", false],
    [{ href: "https://lab.invalid/course/index.html?scoutTheme=invalid", saved: "dark" }, "dark", false],
    [{ dark: true, saved: "invalid" }, "dark", true],
    [{ failRead: true }, "light", true],
  ]) {
    const ui = createThemeHarness(options);
    assert.equal(ui.root.get("data-theme"), expected);
    assert.equal(ui.toggle.hidden, false);
    assert.equal(ui.attributes.get("aria-label"), expected === "dark" ? "ライトモードに切り替える" : "ダークモードに切り替える");
    assert.equal(ui.notice.hidden, !failed);
    assert.equal(ui.errors.length, failed ? 1 : 0);
  }
});

test("theme toggle persists across chapters, reloads and cached back navigation without a conflicting URL override", () => {
  const home = createThemeHarness();
  home.handlers.get("click")();
  assert.equal(home.root.get("data-theme"), "dark");
  assert.equal(home.attributes.get("aria-label"), "ライトモードに切り替える");
  const chapter = createThemeHarness({ href: "https://lab.invalid/course/lab-guide/01-build-virtual-networks.html", home: "../index.html", storage: home.storage });
  assert.equal(chapter.root.get("data-theme"), "dark");
  chapter.handlers.get("click")();
  home.events.get("pageshow")({ persisted: true });
  assert.equal(home.root.get("data-theme"), "light");
  assert.equal(home.attributes.get("aria-label"), "ダークモードに切り替える");
  assert.equal(createThemeHarness({ storage: home.storage, dark: true }).root.get("data-theme"), "light");

  const overridden = createThemeHarness({ href: "https://lab.invalid/course/index.html?scoutTheme=dark&keep=1#notes" });
  overridden.handlers.get("click")();
  assert.equal(overridden.storage.get(overridden.key), "light");
  assert.equal(overridden.location.searchParams.get("scoutTheme"), "light");
  assert.equal(overridden.location.searchParams.get("keep"), "1");
  assert.equal(overridden.location.hash, "#notes");
  assert.equal(createThemeHarness({ href: overridden.location.href, storage: overridden.storage }).root.get("data-theme"), "light");
});

test("theme remains switchable when saving is blocked and shows an explicit warning", () => {
  const ui = createThemeHarness({ failWrite: true });
  ui.handlers.get("click")();
  assert.equal(ui.root.get("data-theme"), "dark");
  assert.equal(ui.attributes.get("aria-label"), "ライトモードに切り替える");
  assert.equal(ui.storage.has(ui.key), false);
  assert.equal(ui.notice.hidden, false);
  assert.equal(ui.errors.length, 1);
});

function createUiHarness(narrow, images = []) {
  function element() {
    const classes = new Set();
    return {
      hidden: false,
      attributes: new Map(),
      handlers: new Map(),
      classList: {
        add: (value) => classes.add(value),
        remove: (value) => classes.delete(value),
        toggle: (value, enabled) => enabled ? classes.add(value) : classes.delete(value),
        contains: (value) => classes.has(value),
      },
      setAttribute(name, value) { this.attributes.set(name, value); },
      removeAttribute(name) { this.attributes.delete(name); delete this[name]; },
      addEventListener(name, handler) { this.handlers.set(name, handler); },
      append(child) { this.child = child; },
      showModal() { this.open = true; },
      close() { this.open = false; this.handlers.get("close")(); },
    };
  }
  const elements = new Map([
    "part-menu", "menu-toggle", "image-preview", "image-preview-image", "image-preview-caption", "image-preview-close",
  ].map((id) => [id, element()]));
  const layout = element();
  const body = element();
  const buttons = [];
  runInNewContext(readFileSync("site/ui.js", "utf8"), {
    window: { matchMedia: () => ({ matches: narrow }) },
    document: {
      body,
      getElementById: (id) => elements.get(id),
      querySelector: () => layout,
      querySelectorAll: () => images,
      createElement: () => { const button = element(); buttons.push(button); return button; },
    },
  });
  return { elements, layout, body, buttons };
}

test("icon menu defaults to collapsed at split-screen widths and keeps an accessible label", () => {
  for (const narrow of [false, true]) {
    const { elements, layout } = createUiHarness(narrow);
    const menu = elements.get("part-menu");
    const toggle = elements.get("menu-toggle");
    assert.equal(toggle.hidden, false);
    assert.equal(menu.hidden, narrow);
    assert.equal(toggle.attributes.get("aria-expanded"), String(!narrow));
    assert.equal(toggle.attributes.get("aria-label"), narrow ? "メニューを表示" : "メニューを閉じる");
    assert.equal(toggle.textContent, undefined, "Menu updates must preserve the icon instead of writing visible text");
    toggle.handlers.get("click")();
    assert.equal(menu.hidden, !narrow);
    assert.equal(layout.classList.contains("menu-collapsed"), !narrow);
    assert.equal(toggle.attributes.get("aria-expanded"), String(narrow));
    assert.equal(toggle.attributes.get("aria-label"), narrow ? "メニューを閉じる" : "メニューを表示");
    assert.equal(toggle.textContent, undefined);
    toggle.handlers.get("click")();
    assert.equal(menu.hidden, narrow);
  }
});

test("image zoom uses the original source and caption and cleans up on dialog close", () => {
  let inserted;
  const image = {
    alt: "設定画面", src: "original.png", currentSrc: "original.png",
    closest: () => null,
    before: (button) => { inserted = button; },
  };
  const linkedImage = { closest: () => ({}) };
  const { elements, body, buttons } = createUiHarness(false, [image, linkedImage]);
  assert.equal(buttons.length, 1, "Existing image links must not become nested controls");
  assert.equal(inserted.child, image);
  assert.equal(inserted.attributes.get("aria-haspopup"), "dialog");
  inserted.handlers.get("click")();
  assert.equal(elements.get("image-preview").open, true);
  assert.equal(elements.get("image-preview-image").src, image.src);
  assert.equal(elements.get("image-preview-image").alt, image.alt);
  assert.equal(elements.get("image-preview-caption").textContent, image.alt);
  assert.equal(body.classList.contains("image-preview-open"), true);
  elements.get("image-preview-close").handlers.get("click")();
  assert.equal(elements.get("image-preview").open, false);
  assert.equal(body.classList.contains("image-preview-open"), false);
  assert.equal(elements.get("image-preview-caption").textContent, "");
  assert.equal(elements.get("image-preview-image").src, undefined);
});

test("Escape explicitly closes an open preview without relying on native dialog cancellation", () => {
  const { elements, body } = createUiHarness(false);
  const preview = elements.get("image-preview");
  let prevented = false;
  const keydown = preview.handlers.get("keydown");
  preview.open = true;
  body.classList.add("image-preview-open");
  keydown({ key: "Enter", preventDefault() { prevented = true; } });
  assert.equal(preview.open, true);
  assert.equal(prevented, false);
  keydown({ key: "Escape", preventDefault() { prevented = true; } });
  assert.equal(preview.open, false);
  assert.equal(prevented, true);
  assert.equal(body.classList.contains("image-preview-open"), false);
  prevented = false;
  keydown({ key: "Escape", preventDefault() { prevented = true; } });
  assert.equal(prevented, false, "Escape outside an open preview must keep its normal behavior");
});

test("local screenshots are embedded so nested pages do not lose their images", () => {
  const page = renderDocument("![説明](../test/fixtures/image.svg)", "lab-guide/demo.md");
  assert.match(page.html, /src="data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+"/);
  assert.match(page.html, /alt="説明"/);
  assert.throws(() => renderDocument("![Invalid](../package.json)", "lab-guide/demo.md"), /unsupported local image/);
});

test("copy controls cover executable code and prompts but not output examples", () => {
  const page = renderDocument("```powershell\nWrite-Host '<VM_IP>'\n```\n\n```kusto\nAZFWNetworkRule | take 10\n```\n\n```prompt\n通信ログを調べてください。\n```\n\n```text\nResponse from: VM\n```", "demo.md");
  assert.equal((page.html.match(/class="copy-code"/g) || []).length, 3);
  assert.match(page.html, /class="language-prompt">通信ログを調べてください。/);
  assert.match(page.html, /Write-Host '&lt;VM_IP&gt;'/);
  assert.match(page.html, /<pre><code class="language-text">Response from: VM/);
  assert.equal(page.tasks.length, 0);
});

test("copy buttons copy only code and report clipboard failures", async () => {
  for (const outcome of ["success", "denied", "unavailable"]) {
    const code = "Write-Host '<VM_IP>'\n";
    const status = { textContent: "", classList: { add() {}, remove() {} } };
    let click;
    let copied;
    let logged = false;
    const button = {
      hidden: true,
      closest: () => ({ querySelector: (selector) => selector === "pre code" ? { textContent: code } : status }),
      addEventListener: (_, handler) => { click = handler; },
    };
    const elements = new Map();
    const config = { current: "demo.md", home: "index.html", pages: [{ source: "demo.md", tasks: [] }] };
    const document = {
      querySelectorAll: (selector) => selector === ".copy-code" ? [button] : selector === "[data-progress-page]" ? [{ dataset: { progressPage: "demo.md" } }] : [],
      getElementById: (id) => {
        if (id === "lab-config") return { textContent: JSON.stringify(config) };
        if (!elements.has(id)) elements.set(id, { addEventListener() {} });
        return elements.get(id);
      },
    };
    runInNewContext(readFileSync("site/progress.js", "utf8"), {
      document, URL,
      navigator: outcome === "unavailable" ? {} : { clipboard: { writeText: async (text) => {
        if (outcome === "denied") throw new Error("Permission denied");
        copied = text;
      } } },
      window: { location: { href: "https://lab.invalid/index.html" }, addEventListener() {}, localStorage: {} },
      console: { error: () => { logged = true; } },
    });
    assert.equal(button.hidden, false);
    await click();
    assert.equal(button.disabled, false);
    if (outcome === "success") {
      assert.equal(copied, code);
      assert.equal(status.textContent, "コピーしました");
      assert.equal(logged, false);
    } else {
      assert.equal(copied, undefined);
      assert.match(status.textContent, /手動でコピー/);
      assert.equal(logged, true);
    }
  }
});

test("participant site preserves local links, Unicode anchors and hints without publishing instructor material", (t) => {
  const output = mkdtempSync(join(tmpdir(), "aznet-pages-test-"));
  t.after(() => rmSync(output, { recursive: true, force: true }));
  const pages = buildSite(output);
  assert.equal(pages.length, 10);
  const home = pages.find((page) => page.output === "index.html");
  assert.equal(home.source, "site/home.md");
  assert.equal(home.tasks.length, 0);
  assert.match(home.html, /class="home-start">[\s\S]*href="lab-guide\/00-overview\.html">ハンズオンを始める/);
  assert.ok(!/<img\b|<table\b/.test(home.html), "Home must stay an entry page without duplicating diagrams or configuration tables");
  const overview = pages.find((page) => page.source === "lab-guide/00-overview.md");
  assert.equal(overview.output, "lab-guide/00-overview.html");
  assert.match(overview.html, /<h1[^>]*>0\. 全体設計と準備<\/h1>/);
  assert.match(overview.html, /data:image\/svg\+xml;base64/);
  const cleanup = pages.find((page) => page.source === "lab-guide/07-cleanup.md");
  assert.match(cleanup.html, /<video\b[^>]*controls[^>]*preload="metadata"[^>]*>[\s\S]*?<source src="azure-network-review\.mp4" type="video\/mp4">[\s\S]*?<\/video>/);
  assert.match(cleanup.html, /href="azure-network-review\.mp4"/);
  assert.deepEqual(readFileSync(join(output, "lab-guide", "azure-network-review.mp4")), readFileSync(join("lab-guide", "azure-network-review.mp4")));
  for (const part of pages.filter((page) => page !== home)) {
    assert.ok(home.html.includes(`href="${part.output}"`), `Home must link directly to ${part.source}`);
  }
  assert.ok(!pages.some((page) => page.source === "Azure-Networking-Lab-Guide.md"));
  assert.ok(!readdirSync(output).includes("Azure-Networking-Instructor-Guide.html"));
  const allIds = pages.flatMap((page) => page.tasks.map((task) => task.id));
  assert.equal(new Set(allIds).size, allIds.length);
  for (const page of pages) {
    const html = readFileSync(join(output, page.output), "utf8");
    const menuButton = html.match(/<button id="menu-toggle"[^>]*>([\s\S]*?)<\/button>/)?.[1];
    assert.ok(menuButton, "The menu toggle must be available on every page");
    assert.match(menuButton, /<svg\b[^>]*aria-hidden="true"/);
    assert.equal(menuButton.replace(/<[^>]*>/g, "").trim(), "", "The menu button must not contain visible text");
    assert.equal((html.match(/data-task-id=/g) || []).length, page.tasks.length);
    assert.ok(!html.includes("{{CONTENT}}"));
    assert.ok(!html.includes("<script src="));
    assert.ok(html.includes(`<a class="site-title" href="${page === home ? "index.html" : "../index.html"}">`), "Every site title must link to home");
    const nav = html.match(/<nav aria-label="パート一覧">[\s\S]*?<\/nav>/)?.[0];
    assert.ok(nav);
    assert.ok(!nav.includes("受講者ガイド"));
    if (page !== home) {
      assert.match(page.html, /href="\.\.\/index\.html">目次<\/a>/);
      assert.match(page.html, /href="00-overview\.html">全体設計と準備<\/a>/);
    }
    for (const [, href] of html.matchAll(/href="([^"]+)"/g)) {
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) continue;
      const url = new URL(href.replaceAll("&amp;", "&"), `https://lab.invalid/${page.output}`);
      const target = resolve(output, decodeURIComponent(url.pathname.slice(1)));
      assert.ok(existsSync(target), `${page.output}: ${href}`);
      if (url.hash) assert.ok(readFileSync(target, "utf8").includes(`id="${decodeURIComponent(url.hash.slice(1))}"`), `${page.output}: ${href}`);
    }
  }
  const lab3 = pages.find((page) => page.source.includes("03-deploy"));
  assert.match(lab3.html, /id="31-ファイアウォールとポリシーをデプロイする"/);
  const firewallSettings = lab3.html.match(/<table>[\s\S]*?<\/table>/)?.[0];
  assert.ok(firewallSettings, "Firewall settings must render as a table");
  assert.match(firewallSettings, /<th>設定<\/th>/);
  assert.match(firewallSettings, /<td>パブリック IP アドレス<\/td>/);
  assert.match(firewallSettings, /<td>その他<\/td>/);
  assert.ok(!lab3.html.includes("|---|"), "Table delimiters must not render as prose");
  for (const page of pages) {
    for (const [, label] of page.html.matchAll(/<label\b[^>]*>([\s\S]*?)<\/label>/g)) {
      assert.ok(!label.includes("<img"), `${page.source}: screenshots must not be part of checkbox labels`);
    }
    const lines = readFileSync(join(page.source), "utf8").split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (!/^!\[/.test(lines[i])) continue;
      assert.equal(lines[i - 1], "", `${page.source}: blank line required before image`);
      assert.equal(lines[i + 1], "", `${page.source}: blank line required after image`);
      assert.ok(!lines[i].includes("[alt text]"), `${page.source}: descriptive alt text required`);
    }
  }
  const lab6 = pages.find((page) => page.source.includes("06-troubleshoot"));
  const stepItems = [...lab6.html.matchAll(/<li class="task-list-item">[\s\S]*?<\/li>/g)].map(([item]) => item);
  const downloadItem = stepItems.find((item) => item.includes('href="scripts/inject-fault.ps1"'));
  assert.ok(downloadItem, "The download link must be inside a numbered step");
  const executionItem = stepItems.find((item) => item.includes('class="copyable-code"') && item.includes("inject-fault.ps1"));
  assert.ok(executionItem, "The injection command must be copyable inside a numbered step");
  for (const name of ["inject-fault.ps1", "restore-connectivity.ps1"]) {
    assert.match(lab6.html, new RegExp(`href="scripts/${name.replace(".", "\\.")}" download="${name.replace(".", "\\.")}"`));
    assert.deepEqual(readFileSync(join(output, "lab-guide", "scripts", name)), readFileSync(join("lab-guide", "scripts", name)));
  }
  assert.throws(() => renderDocument("[Unknown](./scripts/other.ps1)", lab6.source), /unknown local link/);
  assert.ok(!lab6.html.includes("--next-hop-type"), "Fault injection implementation must not be shown in the chapter");
  assert.ok(lab6.tasks.length <= 30, `Chapter 6 must not exceed 30 checkboxes, got ${lab6.tasks.length}`);
  const toolExamples = [...lab6.html.matchAll(/<details>\s*<summary>操作例：([^<]+)<\/summary>[\s\S]*?<\/details>/g)];
  assert.deepEqual(toolExamples.map((match) => match[1]), [
    "ネクスト ホップ", "有効なルート", "ルート テーブルの設定・関連付け",
    "IP フローの確認", "有効なセキュリティ規則", "接続のトラブルシューティング",
    "Windows ファイアウォール", "IIS の応答確認", "ファイアウォール ポリシー",
    "Log Analytics の通信ログ", "Observability Agent",
    "Azure Copilot の Troubleshooting Agent",
  ]);
  for (const [example] of toolExamples) {
    assert.ok(!example.includes("data-task-id="), "Optional tool examples must not become required tasks");
  }
  assert.match(lab6.html, /<details>\s*<summary>ヒント 1:/);
});
