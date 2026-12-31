// Student login: roll number -> one-time code -> dashboard.
(function () {
  const { h } = DS;
  const box = document.getElementById("box");
  let roll = "";
  let timer = null;

  async function post(path, body) {
    const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.detail || "Something went wrong. Try again.");
    return d;
  }

  function stepRoll(prefill = "") {
    const err = h("p", { class: "form-error", role: "alert" });
    const input = h("input", { class: "input", id: "roll", inputmode: "numeric", autocomplete: "username", maxlength: "10", value: prefill, placeholder: "e.g. 24113025" });
    const btn = h("button", { class: "btn btn-primary", type: "submit" }, "Send code");
    box.replaceChildren(h("form", { onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = "";
      roll = input.value.trim();
      if (!/^\d{6,10}$/.test(roll)) { err.textContent = "Enter your roll number (digits only)."; input.focus(); return; }
      btn.disabled = true; btn.textContent = "Sending…";
      try { stepCode(await post("/api/student/otp", { roll_no: roll })); }
      catch (ex) { err.textContent = ex.message; btn.disabled = false; btn.textContent = "Send code"; }
    } },
      h("div", { class: "field" }, h("label", { for: "roll" }, "Roll number"), input),
      btn, err));
    input.focus();
  }

  function stepCode(info) {
    const err = h("p", { class: "form-error", role: "alert" });
    const code = h("input", { class: "input code-input", id: "code", inputmode: "numeric", autocomplete: "one-time-code", maxlength: "6", placeholder: "••••••" });
    const btn = h("button", { class: "btn btn-primary", type: "submit" }, "Log in");
    const resend = h("button", { class: "link-btn", type: "button", disabled: true }, "Send a new code");
    const change = h("button", { class: "link-btn", type: "button", onclick: () => { clearInterval(timer); stepRoll(roll); } }, "Change roll number");

    let wait = 60;
    clearInterval(timer);
    const tick = () => {
      if (wait > 0) { resend.disabled = true; resend.textContent = `Send a new code in ${wait}s`; wait--; }
      else { resend.disabled = false; resend.textContent = "Send a new code"; clearInterval(timer); }
    };
    tick(); timer = setInterval(tick, 1000);
    resend.addEventListener("click", async () => {
      err.textContent = "";
      try { stepCode(await post("/api/student/otp", { roll_no: roll })); } catch (ex) { err.textContent = ex.message; }
    });

    box.replaceChildren(
      info.dev_mode ? h("p", { class: "dev-note" }, "Development mode: the code is printed in the server window, not emailed.") : "",
      h("p", { style: "margin:0 0 14px" }, info.sent_to ? `Enter the 6-digit code sent to ${info.sent_to}.` : `Enter the 6-digit code for roll number ${roll}.`),
      h("form", { onsubmit: async (e) => {
        e.preventDefault();
        err.textContent = "";
        if (!/^\d{6}$/.test(code.value.trim())) { err.textContent = "Enter the 6-digit code."; code.focus(); return; }
        btn.disabled = true; btn.textContent = "Checking…";
        try { await post("/api/student/verify", { roll_no: roll, code: code.value.trim() }); clearInterval(timer); location.href = "/student"; }
        catch (ex) { err.textContent = ex.message; btn.disabled = false; btn.textContent = "Log in"; code.select(); }
      } },
        h("div", { class: "field" }, h("label", { for: "code" }, "One-time code"), code),
        btn, err),
      h("div", { style: "display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:8px" }, change, resend));
    code.focus();
  }

  stepRoll();
})();
