import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { buildSite, renderDocument } from "../scripts/build-pages.mjs";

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
  assert.match(pages.find((page) => page.source.includes("06-troubleshoot")).html, /<details>\s*<summary>ヒント 1:/);
});
