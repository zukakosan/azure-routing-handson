(() => {
  "use strict";
  for (const button of document.querySelectorAll(".copy-code")) {
    const block = button.closest(".copyable-code");
    const status = block.querySelector(".copy-status");
    button.hidden = false;
    button.addEventListener("click", async () => {
      button.disabled = true;
      status.textContent = "";
      status.classList.remove("copy-error");
      try {
        if (!navigator.clipboard?.writeText) {
          throw new Error("Clipboard API is unavailable.");
        }
        await navigator.clipboard.writeText(block.querySelector("pre code").textContent);
        status.textContent = "コピーしました";
      } catch (error) {
        console.error("Could not copy code to clipboard.", error);
        status.classList.add("copy-error");
        status.textContent = "コピーできませんでした。コードを選択して手動でコピーしてください。";
      } finally {
        button.disabled = false;
      }
    });
  }

  const config = JSON.parse(document.getElementById("lab-config").textContent);
  const prefix = "aznet-progress:v1:" + new URL(config.home, window.location.href).pathname.replace(/index\.html$/, "") + ":";
  const current = config.pages.find((page) => page.source === config.current);
  const tasks = config.pages.flatMap((page) => page.tasks);
  const values = new Map(tasks.map((task) => [task.id, task.checked]));
  const inputs = [...document.querySelectorAll("input[data-task-id]")];
  const reset = document.getElementById("reset-progress");
  let storageAvailable = true;

  function reportStorageError(error) {
    storageAvailable = false;
    console.error("Could not access lab progress storage.", error);
    const notice = document.getElementById("storage-error");
    notice.hidden = false;
    notice.textContent = "進捗の保存先にアクセスできません。チェックはこのページを離れると失われる場合があります。ブラウザーのストレージ設定を確認してください。";
  }

  function load() {
    try {
      for (const task of tasks) {
        const saved = window.localStorage.getItem(prefix + task.id);
        if (saved !== null && saved !== "true" && saved !== "false") {
          throw new Error("Invalid saved progress for " + task.id);
        }
        values.set(task.id, saved === null ? task.checked : saved === "true");
      }
    } catch (error) {
      reportStorageError(error);
    }
  }

  function render() {
    for (const input of inputs) {
      input.checked = values.get(input.dataset.taskId);
      input.closest("li").classList.toggle("is-complete", input.checked);
    }
    const selected = current.tasks.length ? current.tasks : tasks;
    const completed = selected.filter((task) => values.get(task.id)).length;
    const total = tasks.filter((task) => values.get(task.id)).length;
    document.getElementById("progress-label").textContent = current.tasks.length ? "このパートの進捗" : "全体の進捗（Optional 含む）";
    document.getElementById("progress-count").textContent = `${completed} / ${selected.length}`;
    const bar = document.getElementById("reading-progress");
    bar.max = selected.length || 1;
    bar.value = completed;
    document.getElementById("overall-progress").textContent = current.tasks.length
      ? `全体 ${total} / ${tasks.length}（Optional 含む）` : "";
    for (const page of config.pages) {
      const label = [...document.querySelectorAll("[data-progress-page]")].find((item) => item.dataset.progressPage === page.source);
      const count = page.tasks.filter((task) => values.get(task.id)).length;
      label.textContent = page.tasks.length ? `${count} / ${page.tasks.length}` : "—";
    }
  }

  load();
  render();
  for (const input of inputs) {
    input.disabled = false;
    input.addEventListener("change", () => {
      values.set(input.dataset.taskId, input.checked);
      if (storageAvailable) {
        try {
          window.localStorage.setItem(prefix + input.dataset.taskId, String(input.checked));
        } catch (error) {
          reportStorageError(error);
        }
      }
      render();
    });
  }
  reset.disabled = false;
  reset.textContent = current.tasks.length ? "このパートのチェックをリセット" : "全体の進捗をリセット";
  reset.addEventListener("click", () => {
    const selected = current.tasks.length ? current.tasks : tasks;
    if (!window.confirm(current.tasks.length ? "このパートのチェックをリセットしますか？" : "全パートの進捗をリセットしますか？")) return;
    for (const task of selected) {
      values.set(task.id, task.checked);
      if (storageAvailable) {
        try {
          window.localStorage.removeItem(prefix + task.id);
        } catch (error) {
          reportStorageError(error);
        }
      }
    }
    render();
  });
  window.addEventListener("storage", (event) => {
    if (event.key === null || event.key.startsWith(prefix)) {
      load();
      render();
    }
  });
})();
