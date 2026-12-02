import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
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
  assert.equal(home.source, "lab-guide/00-overview.md");
  assert.equal(home.tasks.length, 0);
  assert.match(home.html, /<h1[^>]*>0\. 全体設計と準備<\/h1>/);
  assert.match(home.html, /href="lab-guide\/01-build-virtual-networks\.html"/);
  assert.ok(!pages.some((page) => page.source === "Azure-Networking-Lab-Guide.md"));
  assert.ok(!readdirSync(output).includes("Azure-Networking-Instructor-Guide.html"));
  const allIds = pages.flatMap((page) => page.tasks.map((task) => task.id));
  assert.equal(new Set(allIds).size, allIds.length);
  for (const page of pages) {
    const html = readFileSync(join(output, page.output), "utf8");
    assert.equal((html.match(/data-task-id=/g) || []).length, page.tasks.length);
    assert.ok(!html.includes("{{CONTENT}}"));
    assert.ok(!html.includes("<script src="));
    const nav = html.match(/<nav aria-label="パート一覧">[\s\S]*?<\/nav>/)?.[0];
    assert.ok(nav);
    assert.ok(!nav.includes("受講者ガイド"));
    if (page !== home) {
      assert.match(page.html, /href="\.\.\/index\.html">目次<\/a>/);
      assert.match(page.html, /href="\.\.\/index\.html">全体設計と準備<\/a>/);
    }
    for (const [, href] of html.matchAll(/href="([^"]+)"/g)) {
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) continue;
      const url = new URL(href.replaceAll("&amp;", "&"), `https://lab.invalid/${page.output}`);
      const target = resolve(output, decodeURIComponent(url.pathname.slice(1)));
      const targetHtml = readFileSync(target, "utf8");
      if (url.hash) assert.ok(targetHtml.includes(`id="${decodeURIComponent(url.hash.slice(1))}"`), `${page.output}: ${href}`);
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
  const downloadItem = lab6.html.match(/<li>\s*<p><strong>ダウンロード：<\/strong>([\s\S]*?)<\/li>/)?.[1];
  assert.ok(downloadItem?.includes('href="scripts/inject-fault.ps1"'), "The download link must be inside the download bullet");
  const executionItem = lab6.html.match(/<li>\s*<p><strong>実行：<\/strong>([\s\S]*?)<\/li>/)?.[1];
  assert.ok(executionItem?.includes('class="copyable-code"'), "The execution command must be copyable inside the execution bullet");
  assert.ok(executionItem?.includes("inject-fault.ps1"), "The execution bullet must contain the injection command");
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
    "Log Analytics の通信ログ", "Observability Agent（任意）",
    "Azure Copilot の Troubleshooting Agent（任意）",
  ]);
  for (const [example] of toolExamples) {
    assert.ok(!example.includes("data-task-id="), "Optional tool examples must not become required tasks");
  }
  assert.match(lab6.html, /<details>\s*<summary>ヒント 1:/);
});
