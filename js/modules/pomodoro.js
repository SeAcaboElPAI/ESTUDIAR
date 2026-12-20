(function () {
  const { storage, toast, todayKey, emit, on } = window.FocusHub;

  const CIRCUMFERENCE = 2 * Math.PI * 98;
  let config = storage.get("pomo_config", {
    focus: 25,
    short: 5,
    long: 15,
    cycles: 4,
    autoStart: false,
  });

  let statsByDay = storage.get("pomo_stats", {});
  let mode = "focus";
  let running = false;
  let remaining = config.focus * 60;
  let totalSec = config.focus * 60;
  let completedInCycle = 0;
  let intervalId = null;

  function getTodayRecord() {
    const key = todayKey();
    if (!statsByDay[key]) statsByDay[key] = { sessions: 0, minutes: 0 };
    return statsByDay[key];
  }

  function playBell() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.28, ctx.currentTime + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 1.15);
    } catch {}
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function updateUI() {
    const formatted = formatTime(remaining);
    document.getElementById("pomoTimeText").textContent = formatted;
    document.getElementById("miniPomoTime").textContent = formatted;
    document.getElementById("pomoStartBtn").textContent = running ? "Pausar" : "Iniciar";
    document.getElementById("miniPomoToggle").textContent = running ? "⏸" : "▶";

    const labels = {
      focus: "Sesión de enfoque",
      short: "Descanso corto",
      long: "Descanso largo",
    };
    document.getElementById("pomoModeLabel").textContent = labels[mode];
    document.title = running ? `${formatted} · ${labels[mode]} — FocusHub` : "FocusHub Studio — Suite de Productividad";

    const circle = document.getElementById("pomoProgressCircle");
    const ratio = totalSec > 0 ? remaining / totalSec : 1;
    circle.style.strokeDashoffset = CIRCUMFERENCE * (1 - ratio);
    circle.style.stroke = mode === "focus" ? "var(--primary)" : "var(--success)";

    document.querySelectorAll(".pomo-tab[data-mode]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mode === mode);
    });

    const rec = getTodayRecord();
    document.getElementById("pomoTodaySessions").textContent = rec.sessions;
    document.getElementById("pomoTodayMinutes").textContent = `${rec.minutes} min`;
    document.getElementById("pomoCyclePos").textContent = `${(completedInCycle % config.cycles) + 1} / ${config.cycles}`;
  }

  function switchMode(newMode, shouldPause = true) {
    mode = newMode;
    if (shouldPause) pause();
    totalSec = config[mode] * 60;
    remaining = totalSec;
    updateUI();
    emit("pomodoro:state", { running, mode });
  }

  function completePhase() {
    pause();
    playBell();
    if (mode === "focus") {
      const rec = getTodayRecord();
      rec.sessions += 1;
      rec.minutes += config.focus;
      storage.set("pomo_stats", statsByDay);
      completedInCycle += 1;
      emit("data:changed");
      const next = completedInCycle % config.cycles === 0 ? "long" : "short";
      toast("¡Bloque de enfoque completado! Hora de descansar.");
      switchMode(next, true);
    } else {
      toast("Descanso terminado. ¡De vuelta al enfoque!");
      switchMode("focus", true);
    }
    if (config.autoStart) start();
  }

  function start() {
    if (running) return;
    running = true;
    intervalId = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) completePhase();
      else updateUI();
    }, 1000);
    updateUI();
    emit("pomodoro:state", { running: true, mode });
  }

  function pause() {
    running = false;
    if (intervalId) clearInterval(intervalId);
    intervalId = null;
    updateUI();
    emit("pomodoro:state", { running: false, mode });
  }

  function toggle() {
    if (running) pause();
    else start();
  }

  function refreshTaskSelect() {
    const sel = document.getElementById("pomoTaskSelect");
    if (!sel || !window.FocusHub.kanban) return;
    const prev = sel.value;
    const tasks = window.FocusHub.kanban.getActiveTasks();
    sel.innerHTML = `<option value="">— Sin tarea enlazada —</option>`;
    tasks.forEach((t) => {
      const opt = document.createElement("option");
      opt.value = t.id;
      opt.textContent = `[${t.priority.toUpperCase()}] ${t.title}`;
      sel.appendChild(opt);
    });
    sel.value = prev;
  }

  function init() {
    document.getElementById("cfgFocusMin").value = config.focus;
    document.getElementById("cfgShortMin").value = config.short;
    document.getElementById("cfgLongMin").value = config.long;
    document.getElementById("cfgCycles").value = config.cycles;
    document.getElementById("cfgAutoStart").checked = config.autoStart;

    document.getElementById("pomoStartBtn").addEventListener("click", toggle);
    document.getElementById("miniPomoToggle").addEventListener("click", toggle);
    document.getElementById("pomoResetBtn").addEventListener("click", () => switchMode(mode, true));
    document.getElementById("pomoSkipBtn").addEventListener("click", completePhase);

    document.querySelectorAll(".pomo-tab[data-mode]").forEach((btn) => {
      btn.addEventListener("click", () => switchMode(btn.dataset.mode, true));
    });

    document.getElementById("savePomoCfgBtn").addEventListener("click", () => {
      config = {
        focus: Math.max(1, Number(document.getElementById("cfgFocusMin").value) || 25),
        short: Math.max(1, Number(document.getElementById("cfgShortMin").value) || 5),
        long: Math.max(1, Number(document.getElementById("cfgLongMin").value) || 15),
        cycles: Math.max(2, Number(document.getElementById("cfgCycles").value) || 4),
        autoStart: document.getElementById("cfgAutoStart").checked,
      };
      storage.set("pomo_config", config);
      switchMode(mode, true);
      toast("Ajustes de Pomodoro guardados");
    });

    on("data:changed", refreshTaskSelect);
    refreshTaskSelect();
    updateUI();
  }

  function getStats() {
    return getTodayRecord();
  }

  window.FocusHub.pomodoro = { init, toggle, getStats, refreshTaskSelect };
})();
