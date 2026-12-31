// Shared by the OPD and pharmacy dashboards. Load after session.js.
window.DS = window.DS || {};

// Call the API. Sends the session cookie, sends you to login if it has expired,
// and turns error responses into exceptions carrying the server's message.
DS.api = async function (path, options = {}) {
  const opts = { cache: "no-store", ...options, headers: { ...(options.headers || {}) } };
  if (opts.json !== undefined) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(opts.json);
    delete opts.json;
  }
  const r = await fetch(path, opts);
  if (r.status === 401) {
    location.href = "/login?next=" + encodeURIComponent(location.pathname);
    throw new Error("Please log in again");
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.detail || `Something went wrong (${r.status})`);
  return data;
};

// Live updates over WebSocket, reconnecting automatically.
// onEvent receives {event, data}; it also gets {event: "reconnected"} after each (re)connect.
DS.live = function (onEvent) {
  const badge = document.querySelector("[data-live]");
  const proto = location.protocol === "https:" ? "wss" : "ws";
  let ping = null;
  function setBadge(on) {
    if (!badge) return;
    badge.classList.toggle("on", on);
    badge.querySelector("[data-live-text]").textContent = on ? "Live" : "Reconnecting…";
  }
  function connect() {
    const ws = new WebSocket(`${proto}://${location.host}/ws`);
    ws.onopen = () => {
      setBadge(true);
      ping = setInterval(() => ws.readyState === 1 && ws.send("ping"), 25000);
      onEvent({ event: "reconnected" });
    };
    ws.onmessage = (m) => { try { onEvent(JSON.parse(m.data)); } catch { /* ignore bad messages */ } };
    ws.onclose = () => {
      setBadge(false);
      clearInterval(ping);
      setTimeout(connect, 2000);
    };
  }
  connect();
};

// Build DOM safely: h("div", {class: "x", onclick: fn}, "text", child, ...)
// Text is always inserted as text, never as HTML, so names and medicines cannot inject markup.
DS.h = function (tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
};

DS.money = (n) => "₹" + Number(n || 0).toFixed(2);
DS.time = (ts) => new Date(ts * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

DS.STATUS = {
  pending: "Waiting for OPD",
  approved: "Waiting for student",
  rejected: "Rejected",
  confirmed: "Ready to hand over",
  handed_over: "Handed over",
};
DS.ACTION = {
  printed: "Bill printed at pharmacy",
  approved: "Approved",
  rejected: "Rejected",
  new_qr: "New QR code made",
  confirm_failed: "Student confirmation failed",
  confirmed: "Confirmed by student",
  handed_over: "Medicines handed over",
};

DS.chip = (status) => DS.h("span", { class: "chip " + status }, DS.STATUS[status] || status);

DS.itemsTable = function (bill, flagged = []) {
  const { h } = DS;
  const flag = new Set(flagged);
  return h("div", { class: "items" },
    h("div", { class: "items-row" }, h("span", {}, "Medicine"), h("span", { class: "n" }, "Qty"), h("span", { class: "n" }, "Amount")),
    bill.items.map((i) => h("div", { class: "items-row" },
      h("span", {}, i.medicine_name, flag.has(i.medicine_name) ? h("span", { class: "tag-rx" }, "NOT ON Rx") : null),
      h("span", { class: "n" }, i.qty),
      h("span", { class: "n" }, DS.money(i.amount)))),
    h("div", { class: "items-total" }, h("span", {}, "Total"), h("span", { class: "n" }, DS.money(bill.total))));
};

DS.activityList = function (activity) {
  const { h } = DS;
  return h("div", { class: "activity" },
    h("h3", { class: "d-label" }, "Activity"),
    activity.map((a) => h("div", { class: "act-row" },
      h("time", {}, DS.time(a.at)),
      h("span", {}, (DS.ACTION[a.action] || a.action) +
        (a.actor && a.actor !== "print-agent" ? ` by ${a.actor}` : "") +
        (a.detail && a.action === "rejected" ? `: ${a.detail}` : "")))));
};

DS.icon = {
  warn: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>',
};
DS.alert = function (kind, ...content) {
  const el = DS.h("div", { class: "alert " + kind, role: kind === "bad" ? "alert" : null });
  if (kind === "warn") el.insertAdjacentHTML("afterbegin", DS.icon.warn);
  el.append(DS.h("div", {}, ...content));
  return el;
};
