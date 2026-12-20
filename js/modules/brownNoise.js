(function () {
  const { storage, toast, on } = window.FocusHub;

  let settings = storage.get("noise_settings", {
    type: "brown",
    volume: 45,
    filterHz: 650,
    syncPomodoro: false,
  });

  let audioCtx = null;
  let sourceNode = null;
  let filterNode = null;
  let gainNode = null;
  let analyser = null;
  let playing = false;
  let rafId = null;
  let sleepEndTime = null;
  let sleepInterval = null;

  function createNoiseBuffer(ctx, type) {
    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(2, bufferSize, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const output = buffer.getChannelData(ch);
      let lastOut = 0;
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;

      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        if (type === "brown") {
          lastOut = (lastOut + 0.02 * white) / 1.02;
          output[i] = lastOut * 3.2;
        } else if (type === "pink") {
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
          b6 = white * 0.115926;
        } else {
          output[i] = white * 0.35;
        }
      }
    }
    return buffer;
  }

  function startSource() {
    if (sourceNode) {
      try { sourceNode.stop(); } catch {}
      sourceNode.disconnect();
    }
    sourceNode = audioCtx.createBufferSource();
    sourceNode.buffer = createNoiseBuffer(audioCtx, settings.type);
    sourceNode.loop = true;
    sourceNode.connect(filterNode);
    sourceNode.start();
  }

  function play() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      filterNode = audioCtx.createBiquadFilter();
      filterNode.type = "lowpass";
      filterNode.frequency.value = settings.filterHz;

      gainNode = audioCtx.createGain();
      gainNode.gain.value = 0.0001;

      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;

      filterNode.connect(gainNode);
      gainNode.connect(analyser);
      analyser.connect(audioCtx.destination);
    }

    if (audioCtx.state === "suspended") audioCtx.resume();
    if (!playing) {
      startSource();
      playing = true;
      gainNode.gain.cancelScheduledValues(audioCtx.currentTime);
      gainNode.gain.setTargetAtTime((settings.volume / 100) * 0.65, audioCtx.currentTime, 0.15);
      drawVisualizer();
      scheduleSleepTimer();
      updateUI();
    }
  }

  function pause() {
    if (!playing || !audioCtx) return;
    playing = false;
    clearSleepTimer();
    gainNode.gain.cancelScheduledValues(audioCtx.currentTime);
    gainNode.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.12);
    setTimeout(() => {
      if (!playing && sourceNode) {
        try { sourceNode.stop(); } catch {}
      }
    }, 450);
    if (rafId) cancelAnimationFrame(rafId);
    drawIdleCanvas();
    updateUI();
  }

  function toggle() {
    if (playing) pause();
    else play();
  }

  function scheduleSleepTimer() {
    clearSleepTimer();
    const mins = Number(document.getElementById("noiseSleepSelect").value);
    if (!mins || !playing) return;
    sleepEndTime = Date.now() + mins * 60000;
    sleepInterval = setInterval(() => {
      const left = Math.max(0, Math.ceil((sleepEndTime - Date.now()) / 1000));
      const m = Math.floor(left / 60);
      const s = String(left % 60).padStart(2, "0");
      document.getElementById("noiseSleepCountdown").textContent = `Apagado en ${m}:${s}`;
      if (left <= 0) {
        pause();
        toast("Temporizador de ruido finalizado");
      }
    }, 1000);
  }

  function clearSleepTimer() {
    if (sleepInterval) clearInterval(sleepInterval);
    sleepInterval = null;
    sleepEndTime = null;
    const lbl = document.getElementById("noiseSleepCountdown");
    if (lbl) lbl.textContent = "";
  }

  function drawIdleCanvas() {
    const canvas = document.getElementById("noiseCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "rgba(99, 102, 241, 0.4)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, canvas.height / 2);
    ctx.lineTo(canvas.width, canvas.height / 2);
    ctx.stroke();
  }

  function drawVisualizer() {
    const canvas = document.getElementById("noiseCanvas");
    if (!canvas || !analyser) return;
    const ctx = canvas.getContext("2d");
    const data = new Uint8Array(analyser.frequencyBinCount);

    function frame() {
      if (!playing) return;
      rafId = requestAnimationFrame(frame);
      analyser.getByteFrequencyData(data);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const barW = (canvas.width / data.length) * 1.8;
      let x = 0;
      for (let i = 0; i < data.length; i++) {
        const h = (data[i] / 255) * (canvas.height - 16);
        const grad = ctx.createLinearGradient(0, canvas.height - h, 0, canvas.height);
        grad.addColorStop(0, "#8b5cf6");
        grad.addColorStop(1, "#6366f1");
        ctx.fillStyle = grad;
        ctx.fillRect(x, canvas.height - h, barW - 2, h);
        x += barW;
      }
    }
    frame();
  }

  function updateUI() {
    const names = { brown: "Ruido Marrón", pink: "Ruido Rosa", white: "Ruido Blanco" };
    document.getElementById("noisePlayBtn").textContent = playing
      ? `⏸ Pausar ${names[settings.type]}`
      : `▶ Reproducir ${names[settings.type]}`;
    document.getElementById("noiseLiveBadge").textContent = playing ? "Sonando en vivo" : "En pausa";
    document.getElementById("miniNoiseStatus").textContent = playing ? names[settings.type] : "Apagado";
    document.getElementById("miniNoiseToggle").textContent = playing ? "⏸" : "▶";
  }

  function init() {
    document.getElementById("noiseVolume").value = settings.volume;
    document.getElementById("noiseVolumeVal").textContent = `${settings.volume}%`;
    document.getElementById("noiseFilter").value = settings.filterHz;
    document.getElementById("noiseFilterVal").textContent = `${settings.filterHz} Hz`;
    document.getElementById("noiseSyncPomodoro").checked = settings.syncPomodoro;

    document.querySelectorAll("#noiseTypeGroup .seg-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.type === settings.type);
      btn.addEventListener("click", () => {
        settings.type = btn.dataset.type;
        storage.set("noise_settings", settings);
        document.querySelectorAll("#noiseTypeGroup .seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
        if (playing) startSource();
        updateUI();
      });
    });

    document.getElementById("noisePlayBtn").addEventListener("click", toggle);
    document.getElementById("miniNoiseToggle").addEventListener("click", toggle);

    document.getElementById("noiseVolume").addEventListener("input", (e) => {
      settings.volume = Number(e.target.value);
      document.getElementById("noiseVolumeVal").textContent = `${settings.volume}%`;
      storage.set("noise_settings", settings);
      if (gainNode && playing) {
        gainNode.gain.setTargetAtTime((settings.volume / 100) * 0.65, audioCtx.currentTime, 0.05);
      }
    });

    document.getElementById("noiseFilter").addEventListener("input", (e) => {
      settings.filterHz = Number(e.target.value);
      document.getElementById("noiseFilterVal").textContent = `${settings.filterHz} Hz`;
      storage.set("noise_settings", settings);
      if (filterNode) {
        filterNode.frequency.setTargetAtTime(settings.filterHz, audioCtx.currentTime, 0.05);
      }
    });

    document.getElementById("noiseSleepSelect").addEventListener("change", () => {
      if (playing) scheduleSleepTimer();
    });

    document.getElementById("noiseSyncPomodoro").addEventListener("change", (e) => {
      settings.syncPomodoro = e.target.checked;
      storage.set("noise_settings", settings);
    });

    on("pomodoro:state", (e) => {
      if (!settings.syncPomodoro) return;
      if (e.detail.running && e.detail.mode === "focus") play();
      else pause();
    });

    drawIdleCanvas();
    updateUI();
  }

  window.FocusHub.noise = { init, toggle, play, pause };
})();
