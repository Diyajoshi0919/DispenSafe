// Pharmacy dashboard: follow each bill live, show the QR code, record the hand-over.
(async function () {
  const { h, api } = DS;
  const ORDER = { confirmed: 0, approved: 1, rejected: 2, pending: 3, handed_over: 4 };
  let bills = [];
  let selected = null;
  const fresh = new Set();

  await DS.session();

  async function loadBills() {
    bills = await api("/api/pharmacy/bills");
    bills.sort((a, b) => (ORDER[a.status] - ORDER[b.status]) || (b.created_at - a.created_at));
    if (!selected || !bills.some((b) => b.id === selected)) selected = bills[0] ? bills[0].id : null;
    const count = (s) => bills.filter((b) => b.status === s).length;
    document.getElementById("n-pending").textContent = count("pending");
    document.getElementById("n-approved").textContent = count("approved");
    document.getElementById("n-confirmed").textContent = count("confirmed");
    document.getElementById("n-handed").textContent = count("handed_over");
    renderQueue();
    await renderDetail();
  }

  function renderQueue() {
    const q = document.getElementById("queue");
    if (!bills.length) { q.replaceChildren(h("p", { class: "empty" }, "No bills yet today.")); return; }
    q.replaceChildren(...bills.map((b) => h("button", {
      class: "q-card" + (fresh.has(b.id) ? " flash" : ""), type: "button",
      "aria-current": b.id === selected ? "true" : "false",
      onclick: () => { selected = b.id; renderQueue(); renderDetail(); },
    },
      h("span", { class: "q-top" }, h("span", { class: "q-roll" }, b.roll_no), DS.chip(b.status)),
      h("span", { class: "q-name" }, b.student ? b.student.name : "Student not in records"),
      h("span", { class: "q-meta" }, `Bill ${b.bill_no ? "#" + b.bill_no : "#" + b.id} · ${DS.time(b.created_at)} · ${DS.money(b.total)}`))));
    fresh.clear();
  }

  async function renderDetail() {
    const box = document.getElementById("detail");
    if (!selected) { box.replaceChildren(h("p", { class: "empty" }, 'Print a bill to "Verify Printer" and it appears here.')); return; }
    let d;
    try { d = await api(`/api/pharmacy/bills/${selected}`); }
    catch (e) { box.replaceChildren(DS.alert("bad", e.message)); return; }
    const b = d.bill;

    const head = h("div", { class: "d-head" },
      h("div", {},
        h("div", { class: "d-roll" }, b.roll_no),
        h("div", { class: "d-sub" }, b.student ? b.student.name : "Student not in records"),
        h("div", { class: "d-meta" }, `Bill ${b.bill_no ? "#" + b.bill_no : "#" + b.id} · printed ${DS.time(b.created_at)}`,
          b.replaces_bill_id ? ` · corrected version of bill #${b.replaces_bill_id}` : "")),
      DS.chip(b.status));

    box.replaceChildren(head, statusPanel(b),
      h("div", { class: "d-cols" },
        h("div", {}, h("h3", { class: "d-label" }, "Bill"), DS.itemsTable(b)),
        DS.activityList(d.activity)));
  }

  function statusPanel(b) {
    const err = h("p", { class: "form-error", role: "alert" });
    if (b.status === "pending") return h("div", { class: "panel wait" },
      h("div", { class: "big-msg", style: "font-size:24px" }, "Waiting for OPD"),
      h("p", {}, "The OPD is checking this bill against the prescription. The QR code appears here as soon as it is approved."));

    if (b.status === "approved") {
      const img = h("img", { src: `/api/pharmacy/bills/${b.id}/qr.svg?t=${Date.now()}`, alt: "QR code for the student to confirm this bill" });
      const again = h("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: async () => {
        again.disabled = true;
        try { await api(`/api/pharmacy/bills/${b.id}/new-qr`, { method: "POST" }); img.src = `/api/pharmacy/bills/${b.id}/qr.svg?t=${Date.now()}`; }
        catch (e) { err.textContent = e.message; }
        again.disabled = false;
      } }, "New QR code");
      return h("div", { class: "qr-wrap" },
        h("div", { class: "qr-box" }, img),
        h("div", { class: "qr-text" },
          h("div", { class: "big-msg" }, "Approved by OPD"),
          h("p", {}, "Ask the student to scan this code with their phone camera and confirm the bill."),
          h("p", { style: "font-size:13px;color:var(--muted)" }, "The code works once and expires after 15 minutes. If it has expired, make a new one."),
          h("div", { class: "btn-row" }, again), err));
    }

    if (b.status === "confirmed") {
      const btn = h("button", { class: "btn btn-ok", type: "button", onclick: async () => {
        btn.disabled = true;
        try { await api(`/api/pharmacy/bills/${b.id}/handover`, { method: "POST" }); await loadBills(); }
        catch (e) { err.textContent = e.message; btn.disabled = false; }
      } }, "Mark as handed over");
      return h("div", { class: "panel ok" },
        h("div", { class: "big-msg" }, "Hand over medicines"),
        h("p", {}, "OPD approved and the student confirmed this bill on their phone."), btn, err);
    }

    if (b.status === "rejected") return h("div", { class: "panel bad" },
      h("div", { class: "big-msg" }, "Do not hand over"),
      h("p", {}, h("strong", {}, "OPD reason: "), b.reject_reason),
      h("p", {}, 'Correct the bill in the billing software and print it again to "Verify Printer". It will go to the OPD as the corrected version.'));

    return h("div", { class: "panel done" },
      h("div", { class: "big-msg", style: "font-size:24px" }, "Handed over"),
      h("p", {}, "This visit is complete. Every step is saved in the activity log."));
  }

  DS.live(async (m) => {
    if (m.event === "bill_created" && m.data) fresh.add(m.data.id);
    // Jump to a bill when the pharmacist needs to act on it
    if (m.data && ["bill_approved", "bill_confirmed", "bill_rejected"].includes(m.event)) selected = m.data.id;
    if (m.event === "reconnected" || (m.event && m.event.startsWith("bill_"))) await loadBills().catch(() => {});
  });
})();
