// OPD dashboard: review each bill against the prescription, approve or reject.
(async function () {
  const { h, api } = DS;
  const QUICK = ["Medicine not prescribed", "Quantity more than prescribed", "Wrong roll number"];
  const ORDER = { pending: 0, approved: 1, confirmed: 2, rejected: 3, handed_over: 4 };
  let bills = [];
  let selected = null;
  let draftReason = "";
  const fresh = new Set();

  await DS.session();

  async function loadBills({ keepDetail = false } = {}) {
    bills = await api("/api/opd/bills?status=pending,approved,rejected,confirmed,handed_over");
    bills.sort((a, b) => (ORDER[a.status] - ORDER[b.status]) || (b.created_at - a.created_at));
    if (!selected || !bills.some((b) => b.id === selected)) {
      const first = bills.find((b) => b.status === "pending") || bills[0];
      selected = first ? first.id : null;
    }
    renderStats();
    renderQueue();
    if (!keepDetail) await renderDetail();
  }

  function renderStats() {
    const count = (s) => bills.filter((b) => b.status === s).length;
    document.getElementById("n-pending").textContent = count("pending");
    document.getElementById("n-approved").textContent = bills.filter((b) => ["approved", "confirmed", "handed_over"].includes(b.status)).length;
    document.getElementById("n-rejected").textContent = count("rejected");
  }

  function renderQueue() {
    const q = document.getElementById("queue");
    if (!bills.length) { q.replaceChildren(h("p", { class: "empty" }, "No bills yet today.")); return; }
    q.replaceChildren(...bills.map((b) => h("button", {
      class: "q-card" + (fresh.has(b.id) ? " flash" : ""), type: "button",
      "aria-current": b.id === selected ? "true" : "false",
      onclick: () => { selected = b.id; draftReason = ""; renderQueue(); renderDetail(); },
    },
      h("span", { class: "q-top" }, h("span", { class: "q-roll" }, b.roll_no), DS.chip(b.status)),
      h("span", { class: "q-name" }, b.student ? b.student.name : "Student not in records"),
      h("span", { class: "q-meta" }, `${DS.time(b.created_at)} · ${b.items.length} items · ${DS.money(b.total)}`))));
    fresh.clear();
  }

  async function renderDetail() {
    const box = document.getElementById("detail");
    if (!selected) { box.replaceChildren(h("p", { class: "empty" }, "Bills appear here the moment the pharmacy prints them.")); return; }
    let d;
    try { d = await api(`/api/opd/bills/${selected}`); }
    catch (e) { box.replaceChildren(DS.alert("bad", e.message)); return; }
    const b = d.bill, rx = d.prescription, flagged = d.not_on_prescription;

    const head = h("div", { class: "d-head" },
      h("div", {},
        h("div", { class: "d-roll" }, b.roll_no),
        h("div", { class: "d-sub" }, b.student ? `${b.student.name} · ${b.student.programme || ""}` : "Student not in records"),
        h("div", { class: "d-meta" }, `Bill ${b.bill_no ? "#" + b.bill_no : "#" + b.id} · printed ${DS.time(b.created_at)}`,
          b.replaces_bill_id ? ` · corrected version of bill #${b.replaces_bill_id}` : "")),
      DS.chip(b.status));

    const warn = (b.status === "pending" && flagged.length)
      ? DS.alert("warn", flagged.length === 1
          ? `${flagged[0]} is on the bill but not on the prescription.`
          : `${flagged.length} medicines on the bill are not on the prescription.`)
      : null;

    const cols = h("div", { class: "d-cols" },
      h("div", {}, h("h3", { class: "d-label" }, "Pharmacy bill"), DS.itemsTable(b, flagged)),
      h("div", {}, h("h3", { class: "d-label" }, "Prescription on record"), rx ? rxView(rx) : rxForm(b.roll_no)));

    box.replaceChildren(head, warn || "", cols, actions(b), DS.activityList(d.activity));
  }

  function rxView(rx) {
    return h("div", { class: "rx" },
      h("div", { class: "rx-meta" },
        [rx.doctor_name, DS.time(rx.created_at), rx.notes].filter(Boolean).join(" · ")),
      rx.items.length ? rx.items.map((i) => h("div", { class: "rx-row" }, h("span", {}, i.medicine_name), h("span", {}, i.dose || ""))) : h("p", { class: "rx-meta" }, "No medicines listed."),
      rx.photo_file ? h("a", { class: "btn btn-ghost btn-sm", href: `/api/opd/uploads/${encodeURIComponent(rx.photo_file)}`, target: "_blank", rel: "noopener", style: "margin-top:10px" }, "View prescription photo") : null);
  }

  function rxForm(roll) {
    const err = h("p", { class: "form-error", role: "alert" });
    const notes = h("input", { class: "input", id: "rx-notes", placeholder: "e.g. Fever and cold" });
    const items = h("textarea", { class: "input", id: "rx-items", placeholder: "Paracetamol 500mg, 1 tab TDS 10 tabs\nCetirizine 10mg, 1 tab HS 5 tabs" });
    const photo = h("input", { class: "input", id: "rx-photo", type: "file", accept: "image/*,.pdf" });
    const save = h("button", { class: "btn btn-primary btn-sm", type: "submit" }, "Save prescription");
    return h("form", { class: "rx", onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = "";
      const list = items.value.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
        const i = l.indexOf(",");
        return i < 0 ? { medicine_name: l, dose: "" } : { medicine_name: l.slice(0, i).trim(), dose: l.slice(i + 1).trim() };
      });
      if (!list.length && !photo.files[0]) { err.textContent = "Add at least one medicine or a photo."; return; }
      const fd = new FormData();
      fd.append("roll_no", roll); fd.append("notes", notes.value); fd.append("items", JSON.stringify(list));
      if (photo.files[0]) fd.append("photo", photo.files[0]);
      save.disabled = true;
      try { await api("/api/opd/prescriptions", { method: "POST", body: fd }); await renderDetail(); }
      catch (ex) { err.textContent = ex.message; save.disabled = false; }
    } },
      h("p", { class: "rx-meta" }, "No prescription on record. Add it from the doctor's prescription:"),
      h("div", { class: "field" }, h("label", { for: "rx-notes" }, "Notes"), notes),
      h("div", { class: "field" }, h("label", { for: "rx-items" }, "Medicines, one per line: name, dose"), items),
      h("div", { class: "field" }, h("label", { for: "rx-photo" }, "Photo or PDF (optional)"), photo),
      save, err);
  }

  function actions(b) {
    if (b.status === "approved") return DS.alert("ok", h("strong", {}, "Approved. "), "The pharmacy screen is showing the QR code for the student.");
    if (b.status === "confirmed") return DS.alert("ok", h("strong", {}, "Confirmed by the student. "), "Waiting for the pharmacy to hand over.");
    if (b.status === "handed_over") return DS.alert("info", h("strong", {}, "Handed over. "), "This visit is complete.");
    if (b.status === "rejected") return DS.alert("bad", h("strong", {}, "Rejected: "), b.reject_reason, ". The pharmacy can see this reason.");

    const err = h("p", { class: "form-error", role: "alert" });
    const reason = h("input", { class: "input", id: "reason", placeholder: "e.g. ORS not prescribed", value: draftReason,
      oninput: (e) => { draftReason = e.target.value; err.textContent = ""; } });
    const approve = h("button", { class: "btn btn-ok", type: "button", onclick: () => decide("approve") }, "Approve bill");
    const reject = h("button", { class: "btn btn-no", type: "button", onclick: () => decide("reject") }, "Reject bill");

    async function decide(kind) {
      err.textContent = "";
      if (kind === "reject" && !reason.value.trim()) { err.textContent = "Add a reason so the pharmacy knows what to fix."; reason.focus(); return; }
      approve.disabled = reject.disabled = true;
      try {
        await api(`/api/opd/bills/${b.id}/${kind}`, { method: "POST", json: kind === "reject" ? { reason: reason.value.trim() } : {} });
        draftReason = "";
        await loadBills();
      } catch (e) { err.textContent = e.message; approve.disabled = reject.disabled = false; }
    }

    return h("div", { class: "actions" },
      h("div", { class: "field" }, h("label", { for: "reason" }, "Reason, if rejecting"), reason),
      h("div", { class: "chips" }, QUICK.map((q) => h("button", { class: "chip-btn", type: "button",
        onclick: () => { reason.value = draftReason = q; err.textContent = ""; } }, q))),
      h("div", { class: "btn-row" }, approve, reject),
      err);
  }

  DS.live(async (m) => {
    if (m.event === "bill_created" && m.data) {
      fresh.add(m.data.id);
      // Open the new bill unless the doctor is in the middle of reviewing another waiting one
      const current = bills.find((b) => b.id === selected);
      if (!current || current.status !== "pending") selected = m.data.id;
    }
    if (m.event === "reconnected" || (m.event && m.event.startsWith("bill_"))) {
      // Never wipe what the doctor is typing: refresh the list but leave the open bill alone.
      const a = document.activeElement;
      const typing = a && document.getElementById("detail").contains(a) && /INPUT|TEXTAREA/.test(a.tagName);
      await loadBills({ keepDetail: typing }).catch(() => {});
    }
  });
})();
