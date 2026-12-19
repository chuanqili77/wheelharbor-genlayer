import "@fontsource-variable/space-grotesk/index.css";
import "@fontsource/ibm-plex-mono/400.css";
import "./style.css";
import {
  personalLinks,
  $,
  esc,
  short,
  same,
  state,
  fetchRow,
  size,
  tell,
  write,
  init,
  download,
} from "./session";
import { address } from "./deployment.json";
import { explorer } from "./chain";
import evidence from "./evidence/run.json";
import browser from "./evidence/browser.json";
const examples = [
  ...evidence.rows,
  ...browser.receipts.map((r) => ({
    ...r,
    method: "Browser · #" + r.state.id,
    slip: { outcome: "Browser · #" + r.state.id },
  })),
];
const labels = ["Windows", "macOS", "Linux"],
  tags = ["win_amd64", "macosx_11_0_arm64", "manylinux_2_17_x86_64"];
let active = 0,
  record,
  total = 0,
  ticket = 0;
const panel = $("#panel");
function show(title, html) {
  panel.innerHTML =
    '<form method="dialog"><button>×</button></form><h2>' +
    title +
    "</h2>" +
    html;
  if (!panel.open) panel.showModal();
}
$("#contract").href = explorer + "/address/" + address;
$("#guide").onclick = () =>
  show(
    "Release protocol",
    "<p>01　An engineer chooses a PyPI version and a second signer. Validators independently retrieve its file list and compare the three native wheel names and SHA-256 digests.</p><p>02　Only exact CPython and platform tags count. A universal wheel alone is outside this policy. Missing or yanked files block the manifest.</p><p>03　The reviewer signs a fresh check. Changes stop export. A pinned file restricts pip to the three observed hashes. Install dependencies separately.</p>",
  );
$("#receipts").onclick = () =>
  show(
    "Validation receipts",
    personalLinks() +
      examples
        .map(
          (r) =>
            '<a class="row" target="_blank" href="' +
            explorer +
            "/tx/" +
            r.hash +
            '">' +
            esc(r.method) +
            " · " +
            esc(r.execution) +
            " →</a>",
        )
        .join(""),
  );
$("#new").onclick = () => $("#inspect").showModal();
$("#package").onsubmit = (e) => {
  e.preventDefault();
  const { pkg, version, abi, reviewer } = Object.fromEntries(
    new FormData(e.target),
  );
  $("#inspect").close();
  if (!state.account || state.network !== 61999) {
    $("#inspect").showModal();
    return $("#wallet").click();
  }
  if (same(reviewer, state.account))
    return tell("Select an independent reviewer.");
  write(
    "inspect",
    [pkg, version, abi, reviewer],
    0,
    "Inspect " + pkg + " " + version + " · " + abi + " for " + reviewer,
  );
};
function select(i) {
  active = i;
  for (const g of document.querySelectorAll("#stack g"))
    g.classList.toggle("active", Number(g.dataset.i) === i);
  render();
}
$("#stack").innerHTML = [2, 1, 0]
  .map((i) => {
    const y = 42 + i * 53;
    return (
      '<g data-i="' +
      i +
      '" transform="translate(96 ' +
      y +
      ')" stroke="#121b20" stroke-width="2.3" stroke-linejoin="round"><path d="M0 36L111 -12 342 58 228 112Z" fill="' +
      ["#effee1", "#b6d9ff", "#ffbe56"][i] +
      '"/><path d="M0 36L228 112V164L0 88Z" fill="' +
      ["#c0ef87", "#6baeff", "#ff9714"][i] +
      '"/><path d="M228 112L342 58V110L228 164Z" fill="#293237"/><path stroke="#eee" stroke-width="1" d="' +
      Array.from(
        { length: 13 },
        (_, n) => "M" + (236 + n * 8) + " " + (115 - n * 3.8) + "v35",
      ).join("") +
      '"/><text x="14" y="69" transform="skewY(18.5)" font-family="monospace" font-size="17" font-weight="bold" stroke="none">0' +
      (i + 1) +
      " / " +
      labels[i].toUpperCase() +
      '</text><path d="M166 102l46 15v28l-46-15z" fill="none"/><path d="M174 109l31 10m-31-4 31 10m-31-4 31 10" stroke-width="3"/></g>'
    );
  })
  .join("");
$("#stack")
  .querySelectorAll("g")
  .forEach((g) => (g.onclick = () => select(+g.dataset.i)));
function render() {
  $("#new").disabled = state.busy;
  if (!record) return;
  const r = record,
    f = r.files[active];
  $("#number").textContent = String(r.id).padStart(4, "0") + "　·　" + r.status;
  $("#name").textContent = r.name + " @ " + r.version + "　/ " + r.abi;
  $("#matrix").innerHTML = labels
    .map(
      (label, i) =>
        '<button class="tile ' +
        (active === i ? "selected" : "") +
        '"><span class="badge ' +
        (r.files[i].length ? "" : "bad") +
        '">' +
        (r.files[i].length ? "FOUND" : "MISSING") +
        "</span><b>" +
        label +
        "</b><small>" +
        tags[i] +
        "</small></button>",
    )
    .join("");
  document
    .querySelectorAll(".tile")
    .forEach((b, i) => (b.onclick = () => select(i)));
  const mine = same(r.reviewer, state.account);
  const info = {
    REVIEW: mine
      ? "Review the hashes, then sign a fresh check."
      : "The assigned reviewer must recheck these hashes.",
    BLOCKED: "Missing native wheels. Inspect another version.",
    PINNED: "Three target hashes pinned. Export for pip.",
    DRIFT: "Files changed between signatures. Inspect again.",
  };
  $("#detail").innerHTML =
    "<small>" +
    labels[active] +
    "　 /　 " +
    (f.length ? "SHA-256" : "NO MATCHING NATIVE WHEEL") +
    "</small><code>" +
    esc(f.join(" · ")) +
    "</code><details><summary>Submitter " +
    short(r.owner) +
    "　 Reviewer " +
    short(r.reviewer) +
    "</summary><code>Submitter " +
    esc(r.owner) +
    "</code><code>Reviewer " +
    esc(r.reviewer) +
    '</code><a href="https://pypi.org/pypi/' +
    r.name +
    "/" +
    r.version +
    '/json" target="_blank" rel="noopener">PyPI source →</a></details><div class="actions"><span>' +
    info[r.status] +
    '</span><button id="action" class="cta"></button></div>';
  const button = $("#action");
  button.textContent =
    r.status === "PINNED"
      ? "Export lock ↓"
      : r.status === "REVIEW"
        ? "Recheck & pin"
        : "New inspection +";
  button.disabled =
    r.status === "REVIEW" && (!mine || state.busy || state.network !== 61999);
  button.onclick = () => {
    if (r.status === "PINNED")
      return download(
        r.name +
          "==" +
          r.version +
          " " +
          r.files.map((x) => "--hash=sha256:" + x[1]).join(" ") +
          "\n",
        r.name + "-" + r.abi + ".txt",
      );
    if (r.status === "REVIEW")
      return write(
        "approve",
        [r.id],
        r.id,
        "Recheck and pin manifest #" + r.id,
      );
    $("#new").click();
  };
}
async function update(id, tx) {
  const seq = ++ticket;
  if (!id) {
    total = await size();
    id = Number(location.hash.slice(1));
    if (!Number.isSafeInteger(id) || id < 1 || id > total) id = total;
  }
  if (tx?.method === "inspect") id = total;
  if (!id) {
    $("#name").textContent = "Inspect your first release";
    return;
  }
  let row = await fetchRow(id);
  if (tx?.method === "inspect") {
    while (
      !same(row.owner, tx.actor) ||
      row.name !== tx.args[0] ||
      row.version !== tx.args[1] ||
      row.abi !== tx.args[2] ||
      !same(row.reviewer, tx.args[3])
    ) {
      if (--id < 1) throw Error("Manifest unavailable");
      row = await fetchRow(id);
    }
  }
  if (seq !== ticket) return;
  record = row;
  history.replaceState(null, "", "#" + row.id);
  select(0);
  return "Manifest #" + row.id + " · " + row.status;
}
async function browse(end) {
  show("Manifest log", "Reading final records…");
  try {
    if (!end) end = await size();
    const rows = await Promise.all(
      Array.from({ length: Math.min(end, 7) }, (_, i) => fetchRow(end - i)),
    );
    show(
      "Manifest log",
      rows
        .map(
          (r) =>
            '<button class="row" data-id="' +
            r.id +
            '">#' +
            r.id +
            " " +
            esc(r.name) +
            " " +
            esc(r.version) +
            "<small>" +
            r.status +
            "</small></button>",
        )
        .join("") + (end > 7 ? '<button id="older">Earlier →</button>' : ""),
    );
    panel.querySelectorAll("[data-id]").forEach(
      (el) =>
        (el.onclick = () => {
          panel.close();
          update(+el.dataset.id).catch(() => tell("Read failed. Retry."));
        }),
    );
    if ($("#older")) $("#older").onclick = () => browse(end - 7);
  } catch {
    show("Manifest log", "Read failed. Reopen to retry.");
  }
}
$("#history").onclick = () => browse();
$("#refresh").onclick = () =>
  update(record?.id).catch(() => tell("Refresh failed."));
init(update, render);
