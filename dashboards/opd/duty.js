(async function () {
  const doctorList = document.getElementById("doctor-list");
  const currentStatus = document.getElementById("current-status");
  const form = document.getElementById("duty-form");
  const doctorInput = document.getElementById("doctor-name");
  const activateBtn = document.getElementById("activate-btn");
  const deactivateBtn = document.getElementById("deactivate-btn");
  const message = document.getElementById("duty-message");

  const API = "/api/opd/duty";

  function showMessage(text, type) {
    message.textContent = text;
    message.className = "duty-message " + type;
  }

  function render(data) {
    currentStatus.textContent = data.opd_open ? "OPEN" : "CLOSED";
    currentStatus.className = data.opd_open ? "status-open" : "status-closed";

    doctorList.replaceChildren();

    if (!data.doctors || data.doctors.length === 0) {
      doctorList.textContent = "No doctors assigned today.";
      return;
    }

    data.doctors.forEach((doctor) => {
      const item = document.createElement("div");
      item.className = "doctor-item";

      const name = document.createElement("span");
      name.textContent = doctor.name;

      const status = document.createElement("span");
      status.textContent = doctor.active ? "Active" : "Inactive";
      status.className = doctor.active ? "doctor-active" : "doctor-inactive";

      const button = document.createElement("button");
      button.type = "button";
      button.textContent = doctor.active ? "Deactivate" : "Activate";
      button.disabled = !data.opd_open;

      button.addEventListener("click", async () => {
        button.disabled = true;

        try {
          const response = await fetch(`${API}/doctors/${doctor.id}`, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              active: !doctor.active,
            }),
          });

          const result = await response.json();

          if (!response.ok) {
            throw new Error(result.detail || "Could not update doctor.");
          }

          await loadDuty();
          showMessage("Doctor duty updated successfully!", "success");
        } catch (error) {
          showMessage(error.message, "error");
          button.disabled = false;
        }
      });

      item.append(name, status, button);
      doctorList.appendChild(item);
    });
  }

  async function loadDuty() {
    const response = await fetch(API, {
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error("Could not load duty information.");
    }

    const data = await response.json();
    render(data);
  }

  // Add a new doctor.
  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const name = doctorInput.value.trim();

    if (!name) {
      showMessage("Please enter the doctor's name.", "error");
      return;
    }

    activateBtn.disabled = true;

    try {
      const response = await fetch(`${API}/doctors`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not add doctor.");
      }

      doctorInput.value = "";
      await loadDuty();
      showMessage(data.message, "success");
    } catch (error) {
      showMessage(error.message, "error");
    } finally {
      activateBtn.disabled = false;
    }
  });

  // Close OPD and deactivate all doctors.
  deactivateBtn.addEventListener("click", async () => {
    const confirmed = confirm(
      "This will close OPD and deactivate ALL doctors for today. Continue?",
    );

    if (!confirmed) return;

    deactivateBtn.disabled = true;

    try {
      const response = await fetch(`${API}/deactivate`, {
        method: "POST",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not close OPD.");
      }

      await loadDuty();
      showMessage("OPD closed. All doctors deactivated.", "success");
    } catch (error) {
      showMessage(error.message, "error");
    } finally {
      deactivateBtn.disabled = false;
    }
  });

  // Login and log out are handled by opd.js (DS.session), which loads on the same page.

  try {
    await loadDuty();
  } catch (error) {
    showMessage(error.message, "error");
  }
})();
