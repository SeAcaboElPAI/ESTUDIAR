(function () {
  const { storage, toast, escapeHtml, todayKey, emit } = window.FocusHub;

  const DEFAULT_HABITS = [
    { id: "h1", emoji: "💧", name: "Beber 2L de agua", color: "#0ea5e9", logs: {} },
    { id: "h2", emoji: "📖", name: "Leer 20 minutos", color: "#8b5cf6", logs: {} },
    { id: "h3", emoji: "🏃", name: "Ejercicio físico", color: "#10b981", logs: {} },
  ];

  let habits = storage.get("tracker_habits", DEFAULT_HABITS);
  let viewDate = new Date();
  viewDate.setDate(1);

  function save() {
    storage.set("tracker_habits", habits);
    emit("data:changed");
  }

  function calcStreak(habit) {
    let streak = 0;
    const cursor = new Date();
    if (!habit.logs[todayKey(cursor)]) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (habit.logs[todayKey(cursor)]) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }

  function toggleDay(habitId, dateStr) {
    const h = habits.find((x) => x.id === habitId);
    if (!h) return;
    if (h.logs[dateStr]) delete h.logs[dateStr];
    else h.logs[dateStr] = true;
    save();
    render();
  }

  function renderTodaySection() {
    const today = todayKey();
    const chips = document.getElementById("trackerTodayChips");
    chips.innerHTML = "";
    let doneCount = 0;

    habits.forEach((h) => {
      const done = Boolean(h.logs[today]);
      if (done) doneCount++;
      const btn = document.createElement("button");
      btn.className = `habit-chip ${done ? "done" : ""}`;
      if (done) btn.style.background = h.color;
      btn.innerHTML = `<span>${escapeHtml(h.emoji)}</span><span>${escapeHtml(h.name)}</span><span>${done ? "✓" : ""}</span>`;
      btn.addEventListener("click", () => toggleDay(h.id, today));
      chips.appendChild(btn);
    });

    const pct = habits.length ? Math.round((doneCount / habits.length) * 100) : 0;
    document.getElementById("trackerTodayPercent").textContent = `${pct}% (${doneCount}/${habits.length})`;
    document.getElementById("trackerTodayBar").style.width = `${pct}%`;
  }

  function render() {
    renderTodaySection();
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = todayKey();

    document.getElementById("trackerMonthLabel").textContent = viewDate.toLocaleDateString("es-ES", {
      month: "long",
      year: "numeric",
    });

    const table = document.getElementById("trackerTable");
    let headHtml = "<thead><tr><th>Hábito</th><th>Racha</th>";
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      headHtml += `<th class="${ds === today ? "is-today" : ""}">${d}</th>`;
    }
    headHtml += "</tr></thead>";

    let bodyHtml = "<tbody>";
    habits.forEach((h) => {
      const streak = calcStreak(h);
      bodyHtml += `<tr>
        <td>
          <div class="habit-row-title">
            <span>${escapeHtml(h.emoji)} ${escapeHtml(h.name)}</span>
            <button class="icon-btn" data-del-habit="${h.id}" title="Eliminar hábito">✕</button>
          </div>
        </td>
        <td><span class="badge">🔥 ${streak}</span></td>`;

      for (let d = 1; d <= daysInMonth; d++) {
        const ds = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        const checked = Boolean(h.logs[ds]);
        const style = checked ? `style="background:${h.color}"` : "";
        bodyHtml += `<td><button class="day-btn ${checked ? "checked" : ""}" ${style} data-h="${h.id}" data-d="${ds}">✓</button></td>`;
      }
      bodyHtml += "</tr>";
    });
    bodyHtml += "</tbody>";

    table.innerHTML = headHtml + bodyHtml;

    table.querySelectorAll(".day-btn").forEach((btn) => {
      btn.addEventListener("click", () => toggleDay(btn.dataset.h, btn.dataset.d));
    });
    table.querySelectorAll("[data-del-habit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        habits = habits.filter((x) => x.id !== btn.dataset.delHabit);
        save();
        render();
        toast("Hábito eliminado");
      });
    });
  }

  function init() {
    document.getElementById("prevMonthBtn").addEventListener("click", () => {
      viewDate.setMonth(viewDate.getMonth() - 1);
      render();
    });
    document.getElementById("nextMonthBtn").addEventListener("click", () => {
      viewDate.setMonth(viewDate.getMonth() + 1);
      render();
    });
    document.getElementById("addHabitForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("habitNameInput").value.trim();
      if (!name) return;
      habits.push({
        id: "h_" + Date.now(),
        emoji: document.getElementById("habitEmojiInput").value.trim() || "✨",
        name,
        color: document.getElementById("habitColorInput").value,
        logs: {},
      });
      document.getElementById("habitNameInput").value = "";
      save();
      render();
      toast("Hábito añadido");
    });
    render();
  }

  function getStats() {
    const today = todayKey();
    const done = habits.filter((h) => h.logs[today]).length;
    return { done, total: habits.length, percent: habits.length ? Math.round((done / habits.length) * 100) : 0 };
  }

  window.FocusHub.tracker = { init, getStats };
})();
