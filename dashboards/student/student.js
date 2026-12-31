// Student dashboard: today's visit with a progress tracker, details and past visits.
// Refreshes every 10 seconds so the status follows the OPD and pharmacy.
(async function () {
  const { h } = DS;
  const CURRENT_HOURS = 12;   // a bill from the last 12 hours counts as today's visit
  const REFRESH_MS = 10000;

  async function get(path) {
    const r = await fetch(path, { cache: "no-store" });
    if (r.status === 401) { location.href = "/student/login"; throw new Error("logged out"); }
    if (!r.ok) throw new Error("Could not load your data");
    return r.json();
  }

  document.getElementById("logout").addEventListener("click", async () => {
    await fetch("/api/student/logout", { method: "POST" });
    location.href = "/";
  });

  const me = await get("/api/student/me");
  document.getElementById("hello").textContent = "Hello, " + me.name.split(" ")[0];
  document.getElementById("details").replaceChildren(
    h("h2", { class: "h-card", style: "margin-bottom:10px" }, "Your details"),
    h("div", { class: "kv" }, h("span", {}, "Roll number"), h("span", {}, me.roll_no)),
    h("div", { class: "kv" }, h("span", {}, "Name"), h("span", {}, me.name)),
    h("div", { class: "kv" }, h("span", {}, "Programme"), h("span", {}, me.programme || "—")),
    h("div", { class: "kv" }, h("span", {}, "Hostel"), h("span", {}, me.hostel || "—")),
    h("div", { class: "kv" }, h("span", {}, "Email"), h("span", {}, me.email || "—")));

  const dateStr = (ts) => new Date(ts * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const isToday = (ts) => new Date(ts * 1000).toDateString() === new Date().toDateString();

  // Progress: Bill printed -> Verified by OPD -> Confirmed by you -> Medicines collected
  function steps(status) {
    const labels = ["Bill printed", "Verified by OPD", "Confirmed by you", "Medicines collected"];
    const reached = { pending: 1, rejected: 1, approved: 2, confirmed: 3, handed_over: 4 }[status];
    return h("ol", { class: "steps", "aria-label": "Visit progress" }, labels.map((l, i) => {
      const done = i < reached;
      const bad = status === "rejected" && i === 1;
      const now = !done && i === reached;
      return h("li", { class: "step" + (done ? " done" : bad ? " bad" : now ? " now" : "") },
        h("span", { class: "ball", "aria-hidden": "true" }, done ? "✓" : bad ? "!" : String(i + 1)),
        h("span", { class: "step-lbl" }, bad ? "Sent back" : l));
    }));
  }

  const SCAN_ICON = '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7V4a1 1 0 0 1 1-1h3M17 3h3a1 1 0 0 1 1 1v3M21 17v3a1 1 0 0 1-1 1h-3M7 21H4a1 1 0 0 1-1-1v-3"/><rect x="7" y="7" width="4" height="4"/><rect x="13" y="7" width="4" height="4"/><rect x="7" y="13" width="4" height="4"/><path d="M13 13h4v4"/></svg>';

  function statusPanel(b) {
    switch (b.status) {
      case "pending": return h("div", { class: "s-status wait" },
        h("div", { class: "big-msg" }, "OPD is checking your bill"),
        h("p", {}, "Please wait at the counter. This updates by itself."));
      case "rejected": return h("div", { class: "s-status bad" },
        h("div", { class: "big-msg" }, "Bill sent back for correction"),
        h("p", {}, h("strong", {}, "OPD note: "), b.reject_reason || "—"),
        h("p", {}, "The pharmacy will correct and reprint it. You don't need to do anything."));
      case "approved": {
        const icon = h("div", { class: "scan-icon" }); icon.innerHTML = SCAN_ICON;
        return h("div", { class: "s-status scan" }, h("div", { class: "scan-row" }, icon,
          h("div", {}, h("div", { style: "font-weight:700;font-size:17px" }, "Approved by the OPD"),
            h("p", {}, "Open your phone camera and scan the QR code on the pharmacy screen to confirm your bill."))));
      }
      case "confirmed": return h("div", { class: "s-status ok" },
        h("div", { class: "big-msg" }, "Bill confirmed"),
        h("p", {}, "Collect your medicines at the pharmacy counter."));
      default: return h("div", { class: "s-status done" },
        h("div", { class: "big-msg" }, "Medicines collected"),
        h("p", {}, "This visit is complete. Get well soon."));
    }
  }

  function renderVisit(current) {
    const box = document.getElementById("visit");
    if (!current) {
      box.replaceChildren(
        h("h2", { class: "h-card", style: "margin-bottom:8px" }, "No visit today"),
        h("p", { style: "margin:0;color:var(--ink-2)" },
          "When the pharmacy prints your bill, it shows up here. You'll follow it through OPD approval, confirm it by scanning the QR code, then collect your medicines."));
      return;
    }
    box.replaceChildren(
      h("div", { class: "s-card-head" },
        h("h2", { class: "h-card" }, isToday(current.created_at) ? "Today's visit" : "Current visit"),
        h("span", {}, `Bill ${current.bill_no ? "#" + current.bill_no : "#" + current.id} · printed ${DS.time(current.created_at)}`)),
      steps(current.status),
      statusPanel(current),
      DS.itemsTable(current));
  }

  function renderPast(visits) {
    const box = document.getElementById("past");
    const label = (b) => b.status === "handed_over" ? "Collected" :
      b.status === "rejected" ? (b.corrected ? "Corrected" : "Sent back") : DS.STATUS[b.status];
    box.replaceChildren(
      h("h2", { class: "h-card", style: "margin-bottom:10px" }, "Past visits"),
      ...(visits.length ? visits.map((b) => h("div", { class: "visit" },
        h("div", { class: "visit-top" },
          h("span", { class: "visit-date" }, dateStr(b.created_at)),
          h("span", { class: "chip " + b.status }, label(b))),
        h("div", { class: "visit-meds" }, b.items.map((i) => i.medicine_name).join(", ")),
        h("div", { class: "visit-total" }, DS.money(b.total))))
      : [h("p", { style: "margin:0;color:var(--muted)" }, "No earlier visits yet.")]));
  }

  async function refresh() {
    try {
      const bills = await get("/api/student/visits");
      const replaced = new Set(bills.map((b) => b.replaces_bill_id).filter(Boolean));
      bills.forEach((b) => { b.corrected = replaced.has(b.id); });
      const cutoff = Date.now() / 1000 - CURRENT_HOURS * 3600;
      const current = bills.find((b) => b.created_at > cutoff && !b.corrected) || null;
      renderVisit(current);
      renderPast(bills.filter((b) => b !== current));
      document.getElementById("updated").textContent = "Updated " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
    } catch (e) {
      if (e.message !== "logged out") document.getElementById("updated").textContent = "Could not refresh. Retrying…";
    }
  }

  await refresh();
  setInterval(refresh, REFRESH_MS);
})();
