(() => {
  "use strict";
  const menu = document.getElementById("part-menu");
  const toggle = document.getElementById("menu-toggle");
  const layout = document.querySelector(".layout");

  function setMenuExpanded(expanded) {
    menu.hidden = !expanded;
    layout.classList.toggle("menu-collapsed", !expanded);
    toggle.setAttribute("aria-expanded", String(expanded));
    toggle.setAttribute("aria-label", expanded ? "メニューを閉じる" : "メニューを表示");
  }

  setMenuExpanded(!window.matchMedia("(max-width: 1100px)").matches);
  toggle.hidden = false;
  toggle.addEventListener("click", () => setMenuExpanded(menu.hidden));

  const preview = document.getElementById("image-preview");
  const previewImage = document.getElementById("image-preview-image");
  const caption = document.getElementById("image-preview-caption");
  document.getElementById("image-preview-close").addEventListener("click", () => preview.close());
  preview.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && preview.open) {
      event.preventDefault();
      preview.close();
    }
  });
  preview.addEventListener("close", () => {
    document.body.classList.remove("image-preview-open");
    previewImage.removeAttribute("src");
    caption.textContent = "";
  });

  for (const image of document.querySelectorAll("article img")) {
    if (image.closest("a, button")) continue;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "image-zoom";
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-label", `${image.alt || "画像"}を拡大`);
    image.before(button);
    button.append(image);
    button.addEventListener("click", () => {
      previewImage.src = image.currentSrc || image.src;
      previewImage.alt = image.alt;
      caption.textContent = image.alt;
      preview.showModal();
      document.body.classList.add("image-preview-open");
    });
  }
})();
