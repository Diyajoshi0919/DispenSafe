
(async function () {
  const currentDoctor = document.getElementById("current-doctor");
  const currentStatus = document.getElementById("current-status");
  const form = document.getElementById("duty-form");
  const doctorInput = document.getElementById("doctor-name");
  const opdInput = document.getElementById("opd-open");
  const activateBtn = document.getElementById("activate-btn");
  const deactivateBtn = document.getElementById("deactivate-btn");
  const message = document.getElementById("duty-message");

  const API = "/api/opd/duty";

  function showMessage(text, type) {
    message.textContent = text;
    message.className = "duty-message " + type;
  }

  function render(data) {
    currentDoctor.textContent = data.doctor_on_duty || "No doctor assigned";

    currentStatus.textContent = data.opd_open ? "OPEN" : "CLOSED";
    currentStatus.className = data.opd_open
      ? "status-open"
      : "status-closed";

    doctorInput.value = data.doctor_on_duty || "";
    opdInput.value = String(data.opd_open);
  }

  async function loadDuty() {
    try {
      const response = await fetch(API, {
        cache: "no-store"
      });

      if (!response.ok) {
        throw new Error("Could not load duty information.");
      }

      const data = await response.json();
      render(data);

    } catch (error) {
      showMessage(error.message, "error");
    }
  }

  form.addEventListener("submit", async function (event) {
    event.preventDefault();

    const doctorName = doctorInput.value.trim();

    if (!doctorName) {
      showMessage("Please enter the doctor's name.", "error");
      return;
    }

    activateBtn.disabled = true;

    try {
      const response = await fetch(API, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          doctor_name: doctorName,
          opd_open: opdInput.value === "true"
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not update duty.");
      }

      await loadDuty();
      showMessage("Doctor duty updated successfully!", "success");

    } catch (error) {
      showMessage(error.message, "error");
    } finally {
      activateBtn.disabled = false;
    }
  });

  deactivateBtn.addEventListener("click", async function () {
    const confirmed = confirm(
      "Are you sure you want to deactivate today's doctor duty and close OPD?"
    );

    if (!confirmed) return;

    deactivateBtn.disabled = true;

    try {
      const response = await fetch(API + "/deactivate", {
        method: "POST"
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not deactivate duty.");
      }

      await loadDuty();
      showMessage("Doctor duty deactivated successfully.", "success");

    } catch (error) {
      showMessage(error.message, "error");
    } finally {
      deactivateBtn.disabled = false;
    }
  });

  // Authenticate first, then load the duty information.
  await DS.session();
  await loadDuty();

})();
