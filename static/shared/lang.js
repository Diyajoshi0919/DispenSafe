(function () {
  const STORAGE_KEY = "dispensafe-language";

  const translations = {
    hi: {
      "doctors-duty": "ड्यूटी पर डॉक्टर",
      "medicine-availability": "दवाइयों की उपलब्धता",
      "health-notices": "स्वास्थ्य सूचनाएँ",
      "institute-website": "संस्थान की वेबसाइट",
      "hero-title": "परिसर में स्वास्थ्य सेवा, बिना कागजी कार्रवाई के",
      "hero-description":
        "फार्मेसी के बिल ओपीडी द्वारा डिजिटल रूप से सत्यापित किए जाते हैं और आपके फ़ोन पर पुष्टि भेजी जाती है। एक ही बार में अपनी दवाइयाँ प्राप्त करें।",
      "go-dashboard": "अपने डैशबोर्ड पर जाएँ",
      "timings-contact": "समय और संपर्क जानकारी",
      "today-title": "आज औषधालय में",
      opd: "ओपीडी",
      "doctor-duty": "ड्यूटी पर डॉक्टर",
      "pharmacy-hours": "फार्मेसी का समय",
      "bills-waiting": "ओपीडी में लंबित बिल",
      "dashboard-subtitle": "अपनी भूमिका के डैशबोर्ड में लॉग इन करें।",
      "doctors-description":
        "औषधालय के डॉक्टरों को देखें और Eka Care पर अपॉइंटमेंट बुक करें।",
      "opd-description": "डॉक्टरों और ओपीडी कर्मचारियों के लिए।",
      pharmacy: "फार्मेसी",
      "pharmacy-description": "औषधालय के फार्मासिस्टों के लिए।",
      student: "विद्यार्थी",
      "student-description": "औषधालय आने वाले विद्यार्थियों के लिए।",
      "opd-timings": "ओपीडी का समय",
      "mon-fri": "सोमवार से शुक्रवार",
      saturday: "शनिवार",
      "sunday-holidays": "रविवार और छुट्टियाँ",
      emergency: "आपातकालीन सेवा",
      dispensary: "औषधालय",
      ambulance: "एम्बुलेंस",
      "doctor-on-call": "कॉल पर डॉक्टर",
      location: "स्थान",
      "get-directions": "रास्ता देखें",
      "campus-dispensary": "परिसर औषधालय",
      information: "जानकारी",
      "powered-by": "DispenSafe द्वारा संचालित",
      about: "हमारे बारे में",
      services: "सेवाएँ",
      doctors: "डॉक्टर",
      dashboards: "डैशबोर्ड",
      contact: "संपर्क करें",
      login: "लॉग इन",
    },
  };

  let currentLanguage = localStorage.getItem(STORAGE_KEY) || "en";

  function translatePage() {
    document.documentElement.lang = currentLanguage;

    document.querySelectorAll("[data-i18n]").forEach((element) => {
      // Store original English content once
      if (element.dataset.englishText === undefined) {
        element.dataset.englishText = element.innerHTML;
      }

      const key = element.dataset.i18n;

      if (currentLanguage === "hi") {
        element.innerHTML = translations.hi[key] || element.dataset.englishText;
      } else {
        element.innerHTML = element.dataset.englishText;
      }
    });

    document.querySelectorAll("#language-toggle").forEach((button) => {
      button.textContent = currentLanguage === "en" ? "हिंदी" : "English";

      button.setAttribute(
        "aria-label",
        currentLanguage === "en" ? "Switch to Hindi" : "Switch to English",
      );
    });
  }
 

  function setLanguage(language) {
    if (language !== "en" && language !== "hi") return;

    currentLanguage = language;
    localStorage.setItem(STORAGE_KEY, language);
    translatePage();
  }

  document.addEventListener("click", (event) => {
    if (event.target.closest("#language-toggle")) {
      event.preventDefault();
      setLanguage(currentLanguage === "en" ? "hi" : "en");
    }
  });

  window.DispenSafeI18n = {
    setLanguage,
    translatePage,
    getLanguage: () => currentLanguage,
  };

  document.addEventListener("DOMContentLoaded", translatePage);

  if (document.readyState !== "loading") {
    translatePage();
  }
})();
