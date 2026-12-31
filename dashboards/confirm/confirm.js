// Student confirm page, opened by scanning the QR code on the pharmacy screen.
(async function () {
  const { h } = DS;
  const app = document.getElementById("app");
  const token = decodeURIComponent(location.pathname.split("/").pop());

  function expired() {
    app.replaceChildren(
      h("h1", {}, "Code not valid"),
      h("p", { class: "lead" }, "This QR code has expired or was already used. Ask the pharmacy to show a new code for your bill."));
  }

  let bill;
  try {
    const r = await fetch(`/api/confirm/${encodeURIComponent(token)}`, { cache: "no-store" });
    if (!r.ok) return expired();
    bill = await r.json();
  } catch {
    app.replaceChildren(h("h1", {}, "Cannot connect"), h("p", { class: "lead" }, "Make sure your phone is on the campus Wi-Fi and try scanning again."));
    return;
  }

  const err = h("p", { class: "form-error", role: "alert" });
  const roll = h("input", { class: "input", id: "roll", inputmode: "numeric", autocomplete: "off", maxlength: "10", placeholder: bill.roll_no });
  const btn = h("button", { class: "btn btn-ok", type: "submit" }, "Confirm bill");

  app.replaceChildren(
    h("h1", {}, "Confirm your medicines"),
    h("p", { class: "lead" }, "Check that this matches what you are collecting. Confirming replaces the signature on the paper bill."),
    h("p", { class: "d-meta", style: "margin:0 0 6px" }, `Bill ${bill.bill_no ? "#" + bill.bill_no : ""} for roll number ${bill.roll_no}`),
    DS.itemsTable({ items: bill.items, total: bill.total }),
    h("form", { style: "margin-top:18px", onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = "";
      if (!roll.value.trim()) { err.textContent = "Enter your roll number."; roll.focus(); return; }
      btn.disabled = true;
      try {
        const r = await fetch(`/api/confirm/${encodeURIComponent(token)}`, {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ roll_no: roll.value.trim() }) });
        const d = await r.json().catch(() => ({}));
        if (r.status === 404) return expired();
        if (!r.ok) { err.textContent = d.detail || "Could not confirm. Try again."; btn.disabled = false; roll.select(); return; }
        app.replaceChildren(
          h("p", { class: "done-msg" }, "Bill confirmed"),
          h("p", { class: "lead" }, "Collect your medicines at the pharmacy counter."),
          h("p", { class: "d-meta" }, "This code has now been used and will not work again."));
      } catch { err.textContent = "Cannot reach the server. Try again."; btn.disabled = false; }
    } },
      h("div", { class: "field" }, h("label", { for: "roll" }, "Your roll number"), roll),
      btn, err));
})();
