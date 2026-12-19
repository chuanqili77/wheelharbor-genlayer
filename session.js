import { createClient } from "genlayer-js";
import { formatEther } from "viem";
import {
  chain,
  reader,
  read,
  explorer,
  rpc,
  finality,
  succeeded,
  transactionFees,
} from "./chain";
import { address } from "./deployment.json";
export const $ = (s) => document.querySelector(s);
export const esc = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export const short = (a) => (a ? a.slice(0, 6) + "…" + a.slice(-4) : "Guest");
export const same = (a, b) => !!a && a.toLowerCase() === b?.toLowerCase();
// Only terminal records are immutable. Always re-read pending work.
const frozen = new Map();
export async function fetchRow(id) {
  if (frozen.has(id)) return frozen.get(id);
  const row = JSON.parse(await read(address, "get", [id]));
  if (["PINNED", "BLOCKED", "DRIFT"].includes(row.status)) frozen.set(id, row);
  return row;
}
export const size = async () => Number(await read(address, "size"));
export const state = { account: "", network: 0, busy: false };
const choices = new Map();
function register(p, name, key) {
  if (!p?.request) return;
  const brand = /okx|okex/i.test(key + " " + name)
    ? "OKX Wallet"
    : /metamask/i.test(key + " " + name)
      ? "MetaMask"
      : name;
  if (![...choices.values()].includes(p) && !choices.has(brand))
    choices.set(brand, p);
}
window.addEventListener("eip6963:announceProvider", ({ detail: d }) =>
  register(d.provider, d.info.name, d.info.rdns),
);
window.dispatchEvent(new Event("eip6963:requestProvider"));
let provider,
  refresh,
  render,
  activeHash = "",
  generation = 0;
const modal = $("#walletBox"),
  entry = $("#wallet"),
  notice = $("#notice"),
  label = entry.innerHTML;
export function tell(msg, hash = activeHash) {
  notice.hidden = false;
  notice.innerHTML =
    "<span>" +
    esc(msg) +
    "</span>" +
    (hash
      ? ' <a target="_blank" rel="noopener" href="' +
        explorer +
        "/tx/" +
        hash +
        '">Receipt →</a>'
      : "") +
    '<button aria-label="Dismiss">×</button>';
  notice.querySelector("button").onclick = () => (notice.hidden = true);
}
const request = (p, method, params = []) => p.request({ method, params });
function detach() {
  generation++;
  for (const ev of ["accountsChanged", "chainChanged"])
    provider?.removeListener?.(ev, sync);
  provider?.removeListener?.("disconnect", disconnect);
  provider = undefined;
  state.account = "";
  state.network = 0;
  entry.innerHTML = label;
}
function disconnect() {
  detach();
  modal.close();
  render();
}
async function sync() {
  const p = provider,
    n = ++generation;
  if (!p) return;
  try {
    const [accounts, net] = await Promise.all([
      request(p, "eth_accounts"),
      request(p, "eth_chainId"),
    ]);
    if (n !== generation) return;
    if (!accounts.length) return disconnect();
    state.account = accounts[0];
    state.network = Number(net);
    entry.textContent =
      state.network === 61999 ? "● " + short(state.account) : "Switch network";
    render();
    if (modal.open) panel();
  } catch {
    if (n === generation) {
      disconnect();
      tell("Wallet unavailable. Reconnect to continue.");
    }
  }
}
async function connect(p) {
  try {
    modal.close();
    tell("Approve the connection in your wallet.");
    await request(p, "eth_requestAccounts");
    detach();
    provider = p;
    for (const ev of ["accountsChanged", "chainChanged"]) p.on?.(ev, sync);
    p.on?.("disconnect", disconnect);
    notice.hidden = true;
    await sync();
    if (state.account && state.network !== 61999) panel();
  } catch (e) {
    tell(
      e.code === 4001 ? "Connection declined." : "Wallet connection failed.",
    );
  }
}
async function switchNet() {
  const p = provider,
    chainId = "0xf22f";
  try {
    try {
      await request(p, "wallet_switchEthereumChain", [{ chainId }]);
    } catch (e) {
      if (e.code !== 4902) throw e;
      await request(p, "wallet_addEthereumChain", [
        {
          chainId,
          chainName: "Stable Studionet",
          nativeCurrency: chain.nativeCurrency,
          rpcUrls: [rpc],
        },
      ]);
      await request(p, "wallet_switchEthereumChain", [{ chainId }]);
    }
    await sync();
  } catch {
    modal.close();
    tell("Switch to Stable Studionet (61999) in your wallet.");
  }
}
function panel() {
  modal.innerHTML =
    '<form method="dialog"><button aria-label="Close">×</button></form><h2>Signing account</h2>';
  if (provider) {
    modal.innerHTML +=
      "<p>Browser wallet · " +
      esc(state.network === 61999 ? "Stable Studionet" : state.network) +
      "</p><code>" +
      esc(state.account) +
      '</code><p id="bal"></p><button id="drop">Disconnect</button>';
    if (state.network !== 61999) {
      modal.insertAdjacentHTML(
        "beforeend",
        '<button id="switch">Switch to 61999</button>',
      );
      $("#switch").onclick = switchNet;
    } else {
      const el = $("#bal");
      el.textContent = "Reading balance…";
      reader
        .getBalance({ address: state.account })
        .then((v) => (el.textContent = formatEther(v) + " GEN"))
        .catch(() => (el.textContent = "Balance unavailable"));
    }
    $("#drop").onclick = disconnect;
  } else {
    register(window.okxwallet, "OKX Wallet", "okx");
    for (const p of window.ethereum?.providers || [window.ethereum]) {
      if (p?.isOkxWallet || p?.isOKExWallet || p === window.okxwallet)
        register(p, "OKX Wallet", "okx");
      else if (
        p?.isMetaMask &&
        !(
          choices.has("OKX Wallet") &&
          !choices.has("MetaMask") &&
          p === window.ethereum &&
          !window.ethereum?.providers
        )
      )
        register(p, "MetaMask", "metamask");
      else if (!choices.size) register(p, "Browser wallet", "");
    }
    if (choices.size === 1) return connect([...choices.values()][0]);
    if (!choices.size)
      modal.innerHTML +=
        "<p>Open this page in a wallet browser or install MetaMask or OKX Wallet. Reading is free without a wallet.</p>";
    for (const [name, p] of choices) {
      const b = document.createElement("button");
      b.textContent = name;
      b.onclick = () => connect(p);
      modal.append(b);
    }
  }
  if (!modal.open) modal.showModal();
}
entry.onclick = panel;
const key = "pending:" + address;
const trail = "receipts:" + address;
export const recent = () =>
  JSON.parse(localStorage.getItem(trail) || "[]").filter((h) =>
    /^0x[a-f0-9]{64}$/i.test(h),
  );
export function personalLinks() {
  const links = recent();
  return links.length
    ? "<h3>On this device</h3>" +
        links
          .map(
            (h) =>
              '<p><a href="' +
              explorer +
              "/tx/" +
              h +
              '" target="_blank" rel="noopener">' +
              short(h) +
              " →</a></p>",
          )
          .join("")
    : "";
}
async function settle(info) {
  const { hash, id, actor, args, method } = info;
  activeHash = hash;
  state.busy = true;
  render();
  try {
    const tx = await finality(hash, (status) =>
      tell("Consensus · " + status, hash),
    );
    if (!succeeded(tx)) {
      sessionStorage.removeItem(key);
      tell(
        "Execution failed · " +
          (typeof tx.reason === "string" ? tx.reason : tx.statusName),
        hash,
      );
      return;
    }
    tell("Execution succeeded · Reading final state…");
    try {
      const detail = await refresh(id, { actor, args, method });
      sessionStorage.removeItem(key);
      tell("Finalized · " + (detail || "State updated"), hash);
    } catch {
      tell("Execution succeeded. Retry the read before sending again.", hash);
    }
  } catch {
    tell("Still awaiting finality. Resume with Retry.", hash);
  } finally {
    activeHash = "";
    state.busy = !!sessionStorage.getItem(key);
    $("#retry").hidden = !state.busy;
    render();
  }
}
export async function write(method, args, id, purpose) {
  if (state.busy) return;
  if (!provider || state.network !== 61999) return panel();
  const p = provider,
    actor = state.account;
  state.busy = true;
  render();
  let hash;
  try {
    tell("Estimating consensus fees…");
    const fees = await transactionFees();
    if (
      !confirm(
        [
          purpose,
          actor,
          "Stable Studionet · 61999",
          "Fee deposit " + formatEther(fees.feeValue) + " GEN",
        ].join("\n"),
      )
    ) {
      tell("Cancelled before signing.");
      return;
    }
    const [a, n] = await Promise.all([
      request(p, "eth_accounts"),
      request(p, "eth_chainId"),
    ]);
    if (p !== provider || !same(a[0], actor) || Number(n) !== 61999)
      throw Error("Account or network changed.");
    tell("Waiting for wallet signature…");
    const client = createClient({ chain, account: actor, provider: p });
    hash = await client.writeContract({
      address,
      functionName: method,
      args,
      fees,
      value: 0n,
      leaderOnly: false,
    });
    const info = { hash, id, actor, args, method };
    tell("Submitted · Waiting for consensus", hash);
    sessionStorage.setItem(key, JSON.stringify(info));
    try {
      localStorage.setItem(
        trail,
        JSON.stringify([hash, ...recent()].slice(0, 12)),
      );
    } catch {}
    await settle(info);
  } catch (e) {
    tell(
      e.code === 4001
        ? "Signature declined."
        : String(e.shortMessage || e.message).slice(0, 150),
      hash,
    );
  } finally {
    if (!hash) {
      state.busy = false;
      render();
    }
  }
}
export function init(update, paint) {
  refresh = update;
  render = paint;
  $("#retry").onclick = () => {
    $("#retry").hidden = true;
    settle(JSON.parse(sessionStorage.getItem(key)));
  };
  if (sessionStorage.getItem(key)) $("#retry").click();
  else
    refresh().catch(() => tell("Final records unavailable. Refresh to retry."));
}
export function download(text, name) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
