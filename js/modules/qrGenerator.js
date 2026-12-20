(function () {
  const { toast } = window.FocusHub;

  let currentMode = "text";
  let lastResult = null;

  function buildPayload() {
    if (currentMode === "text") {
      return document.getElementById("qrTextInput").value.trim() || "https://github.com";
    }
    if (currentMode === "wifi") {
      const ssid = document.getElementById("qrWifiSsid").value.trim();
      const pass = document.getElementById("qrWifiPass").value;
      const sec = document.getElementById("qrWifiSec").value;
      const esc = (s) => s.replace(/([\\;,:"])/g, "\\$1");
      return `WIFI:T:${sec};S:${esc(ssid || "MiWiFi")};P:${sec === "nopass" ? "" : esc(pass)};;`;
    }
    if (currentMode === "whatsapp") {
      const phone = document.getElementById("qrWaPhone").value.replace(/\D/g, "");
      const msg = document.getElementById("qrWaMsg").value.trim();
      return `https://wa.me/${phone || "34600000000"}${msg ? `?text=${encodeURIComponent(msg)}` : ""}`;
    }
    if (currentMode === "email") {
      const to = document.getElementById("qrMailTo").value.trim();
      const subj = document.getElementById("qrMailSubj").value.trim();
      const body = document.getElementById("qrMailBody").value.trim();
      const params = new URLSearchParams();
      if (subj) params.set("subject", subj);
      if (body) params.set("body", body);
      const q = params.toString();
      return `mailto:${to || "hola@ejemplo.com"}${q ? `?${q}` : ""}`;
    }
    return "FocusHub";
  }

  function updateQR() {
    const payload = buildPayload();
    const ec = document.getElementById("qrEcLevel").value;
    const fg = document.getElementById("qrFgColor").value;
    const bg = document.getElementById("qrBgColor").value;
    const canvas = document.getElementById("qrCanvas");
    const info = document.getElementById("qrInfoLabel");

    try {
      const res = window.QRCodeLib.generateMatrix(payload, ec);
      lastResult = { ...res, fg, bg };
      window.QRCodeLib.renderToCanvas(canvas, res.matrix, { fg, bg, size: 300, quiet: 4 });
      info.textContent = `Versión ${res.version} (${res.size}×${res.size} módulos) · Nivel ${ec}`;
    } catch (err) {
      info.textContent = err.message;
    }
  }

  function downloadPNG() {
    if (!lastResult) return;
    const exportSize = Number(document.getElementById("qrSizeSelect").value) || 512;
    const offscreen = document.createElement("canvas");
    window.QRCodeLib.renderToCanvas(offscreen, lastResult.matrix, {
      fg: lastResult.fg,
      bg: lastResult.bg,
      size: exportSize,
      quiet: 4,
    });
    const link = document.createElement("a");
    link.download = `focushub-qr-${exportSize}px.png`;
    link.href = offscreen.toDataURL("image/png");
    link.click();
    toast("QR descargado en PNG");
  }

  function downloadSVG() {
    if (!lastResult) return;
    const svg = window.QRCodeLib.renderToSVG(lastResult.matrix, {
      fg: lastResult.fg,
      bg: lastResult.bg,
      quiet: 4,
    });
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.download = "focushub-qr.svg";
    link.href = url;
    link.click();
    URL.revokeObjectURL(url);
    toast("QR descargado en SVG");
  }

  function init() {
    document.querySelectorAll("#qrModeTabs .pomo-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentMode = btn.dataset.qrmode;
        document.querySelectorAll("#qrModeTabs .pomo-tab").forEach((b) => b.classList.toggle("active", b === btn));
        document.querySelectorAll(".qr-fields").forEach((el) => el.classList.add("hidden"));
        document.getElementById(`qrFields-${currentMode}`).classList.remove("hidden");
        updateQR();
      });
    });

    const inputs = [
      "qrTextInput", "qrWifiSsid", "qrWifiPass", "qrWifiSec",
      "qrWaPhone", "qrWaMsg", "qrMailTo", "qrMailSubj", "qrMailBody",
      "qrFgColor", "qrBgColor", "qrEcLevel",
    ];
    inputs.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("input", updateQR);
    });

    document.getElementById("downloadQrPng").addEventListener("click", downloadPNG);
    document.getElementById("downloadQrSvg").addEventListener("click", downloadSVG);

    updateQR();
  }

  window.FocusHub.qr = { init };
})();
