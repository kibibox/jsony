// FILE: website/src/client/site.ts
const active = document.querySelector(".side [aria-current]");
if (active instanceof HTMLElement && active.offsetParent && active.offsetTop > innerHeight - 155)
  active.parentElement!.scrollTop = active.offsetTop - innerHeight / 3;
const dialog = document.querySelector("dialog")!;
const query = dialog.querySelector("input")!;
const results = dialog.querySelector("ol")!;
const info = dialog.querySelector("output")!;
const theme = document.querySelector<HTMLSelectElement>("#theme")!;
function apply(mode: string) {
  theme.value = mode;
  document.documentElement.dataset.theme = mode;
}
try {
  apply(localStorage.getItem("jsony-theme") || "system");
} catch {}
theme.onchange = () => {
  apply(theme.value);
  try {
    localStorage.setItem("jsony-theme", theme.value);
  } catch {}
};
for (const pre of document.querySelectorAll("pre")) {
  const button = document.createElement("button");
  button.className = "copy";
  button.textContent = "Copy";
  button.setAttribute("aria-label", "Copy " + (pre.getAttribute("aria-label") || "code"));
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(pre.textContent);
      button.textContent = "Copied";
    } catch {
      button.textContent = "Select text";
    }
    setTimeout(() => (button.textContent = "Copy"), 1800);
  };
  const wrap = document.createElement("div");
  wrap.className = "snippet";
  pre.replaceWith(wrap);
  wrap.append(pre, button);
}
type Entry = { title: string; section: string; text: string; url: string };
let index: Entry[] = [];
function search() {
  const terms = query.value.toLowerCase().trim().split(/\s+/);
  const matches = index
    .map((item) => {
      const fields = [item.title, item.section, item.text].map((x) => x.toLowerCase());
      if (item.title === "Document API" && !item.section) fields.push("jsony.document", "jsonydocument");
      const scores = terms.map((term) =>
        Math.max(
          ...fields.map((field, i) => (field === term ? 50 : field.includes(term) ? ([12, 9, 1][i] ?? 1) : 0)),
        ),
      );
      return { item, score: scores.includes(0) ? 0 : scores.reduce((a, b) => a + b, 0) };
    })
    .filter((x) => x.score)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);
  results.replaceChildren(
    ...matches.map(({ item }) => {
      const li = document.createElement("li"),
        link = document.createElement("a");
      link.href = item.url;
      link.textContent = item.title + (item.section ? " › " + item.section : "");
      link.onclick = () => dialog.close();
      li.append(link);
      return li;
    }),
  );
  info.textContent = matches.length
    ? "Top results · " + matches.length
    : "No matches. Try a type or API name.";
}
async function openSearch() {
  dialog.showModal();
  query.focus();
  query.select();
  try {
    if (!index.length) index = await (await fetch(dialog.dataset.index!)).json();
    search();
  } catch {
    info.textContent = "Search index unavailable. Browse Documentation instead.";
  }
}
query.oninput = search;
document.querySelector<HTMLButtonElement>("#search")!.onclick = openSearch;
document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    void openSearch();
  }
  if (event.key === "Escape")
    document.querySelectorAll("details[open]").forEach((el) => el.removeAttribute("open"));
  if (!dialog.open) return;
  const links = Array.from(results.querySelectorAll("a"));
  if (event.key === "Enter" && document.activeElement === query) {
    event.preventDefault();
    links[0]?.click();
  }
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    const next = links.findIndex((x) => x === document.activeElement) + (event.key === "ArrowDown" ? 1 : -1);
    (links[next] ?? query).focus();
  }
});

function setupPronunciation() {
  const rows = [...document.querySelectorAll<HTMLElement>(".pronunciation")];
  if (!rows.length || typeof Audio === "undefined") return;
  let audio: HTMLAudioElement | undefined;
  let timeout: number | undefined;
  function render(state: "Listen" | "Loading" | "Stop" | "Error") {
    const busy = state === "Loading" || state === "Stop";
    for (const row of rows) {
      const button = row.querySelector("button")!;
      button.hidden = false;
      button.setAttribute("aria-label", (state === "Loading" ? "Stop loading " : busy ? "Stop " : "Listen to ") + row.dataset.name + " pronunciation");
      button.querySelector("span")!.textContent = busy ? state : "Listen";
      row.querySelector("a")!.hidden = state !== "Error";
      row.querySelector('[role="status"]')!.textContent = state === "Error" ? "Pronunciation audio is unavailable." : "";
    }
  }
  function reset(failed = false) {
    const previous = audio;
    audio = undefined;
    window.clearTimeout(timeout);
    previous?.pause();
    render(failed ? "Error" : "Listen");
  }
  async function toggle() {
    if (audio) return reset();
    const clip = new Audio();
    audio = clip;
    const fail = () => { if (audio === clip) reset(true); };
    clip.onerror = fail;
    clip.onplaying = () => { if (audio === clip) render("Stop"); };
    clip.onpause = clip.onended = () => { if (audio === clip) reset(); };
    timeout = window.setTimeout(fail, 20000);
    render("Loading");
    try {
      clip.src = rows[0]!.querySelector("a")!.href;
      await clip.play();
    } catch {
      fail();
    }
  }
  for (const row of rows) row.querySelector("button")!.addEventListener("click", toggle);
  window.addEventListener("pagehide", () => reset());
  render("Listen");
}
setupPronunciation();
