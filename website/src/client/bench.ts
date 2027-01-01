// FILE: website/src/client/bench.ts
import { type Campaign, type Metric, fixtures, display } from "./campaign.ts";
async function start() {
  const link = document.querySelector<HTMLAnchorElement>("#campaign-data")!;
  const response = await fetch(link.href);
  if (!response.ok) throw Error("Missing snapshot");
  const c: Campaign = await response.json();
  if (
    c.schema !== 1 ||
    !Object.values(c.versions).every((v) => /^[\w.-]+$/.test(v)) ||
    !/^[\w.-]+$/.test(c.node) ||
    c.results.some(
      (r) =>
        !/^\w+$/.test(r.lib) ||
        !/^\w+$/.test(r.name) ||
        !/^\w+$/.test(r.category) ||
        !/^[A-Z ]+$/.test(r.status) ||
        Object.entries(r).some(
          ([key, v]) => !["lib", "name", "status", "category"].includes(key) && !Number.isFinite(v),
        ),
    )
  )
    throw Error("Invalid snapshot");
  const select = (id: string) => document.querySelector<HTMLSelectElement>("#" + id)!;
  const family = select("family"),
    fixture = select("fixture"),
    metric = select("metric");
  function update() {
    const { chart, sizes } = display(c, family.value, fixture.value, metric.value as Metric);
    document.getElementById("comparison")!.innerHTML = chart;
    document.getElementById("sizes")!.innerHTML = sizes;
  }
  function datasets() {
    const names = new Set(c.results.filter((r) => r.category === family.value).map((r) => r.name));
    const defaults: Record<string, string> = {
      A: "rows",
      B: "big",
      C: "connected",
      D: "bytes",
      E: "equal",
      F: "rows",
    };
    fixture.replaceChildren(...Array.from(names, (name) => new Option(fixtures[name], name)));
    fixture.value = defaults[family.value]!;
    update();
  }
  family.onchange = datasets;
  metric.onchange = fixture.onchange = update;
  datasets();
  for (const control of [family, fixture, metric]) control.disabled = false;
}
start().catch(
  () =>
    (document.querySelector(".scale")!.textContent =
      "Interactive results unavailable. Download the snapshot below."),
);
