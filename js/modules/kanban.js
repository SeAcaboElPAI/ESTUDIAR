(function () {
  const { storage, toast, escapeHtml, todayKey, emit } = window.FocusHub;

  const DEFAULT_TASKS = [
    {
      id: "t1",
      title: "Subir FocusHub a GitHub Pages",
      desc: "Crear repositorio público, subir archivos y activar Pages desde Settings.",
      status: "todo",
      priority: "alta",
      tag: "Proyecto",
      due: todayKey(),
    },
    {
      id: "t2",
      title: "Configurar rutina de hábitos",
      desc: "Añadir 3 hábitos clave en el Tracker mensual.",
      status: "doing",
      priority: "media",
      tag: "Personal",
      due: "",
    },
    {
      id: "t3",
      title: "Probar el generador de Ruido Marrón",
      desc: "Ajustar la frecuencia del filtro paso-bajo a un nivel cómodo.",
      status: "done",
      priority: "baja",
      tag: "Enfoque",
      due: "",
    },
  ];

  let tasks = storage.get("kanban_tasks", DEFAULT_TASKS);
  let draggedId = null;

  function save() {
    storage.set("kanban_tasks", tasks);
    emit("data:changed");
  }

  function render() {
    const query = (document.getElementById("kanbanSearch")?.value || "").toLowerCase().trim();
    const prio = document.getElementById("kanbanPriorityFilter")?.value || "all";
    const cols = {
      todo: document.getElementById("col-todo"),
      doing: document.getElementById("col-doing"),
      done: document.getElementById("col-done"),
    };

    Object.values(cols).forEach((el) => { if (el) el.innerHTML = ""; });
    const counts = { todo: 0, doing: 0, done: 0 };
    const today = todayKey();

    tasks.forEach((task) => {
      if (prio !== "all" && task.priority !== prio) return;
      if (query) {
        const hay = `${task.title} ${task.desc} ${task.tag}`.toLowerCase();
        if (!hay.includes(query)) return;
      }

      counts[task.status]++;
      const isOverdue = task.due && task.status !== "done" && task.due < today;

      const card = document.createElement("article");
      card.className = "task-card";
      card.draggable = true;
      card.dataset.id = task.id;

      card.innerHTML = `
        <div class="task-top">
          <div class="task-title">${escapeHtml(task.title)}</div>
        </div>
        ${task.desc ? `<p class="task-desc">${escapeHtml(task.desc)}</p>` : ""}
        <div class="task-tags">
          <span class="pill pill-${task.priority}">${task.priority.toUpperCase()}</span>
          ${task.tag ? `<span class="pill pill-tag">${escapeHtml(task.tag)}</span>` : ""}
          ${task.due ? `<span class="pill ${isOverdue ? "pill-overdue" : "pill-tag"}">📅 ${task.due}</span>` : ""}
        </div>
        <div class="task-actions">
          <div class="task-move-btns">
            ${task.status !== "todo" ? `<button class="icon-btn" data-move="-1" title="Mover izquierda">←</button>` : ""}
            ${task.status !== "done" ? `<button class="icon-btn" data-move="1" title="Mover derecha">→</button>` : ""}
          </div>
          <div class="task-crud-btns">
            <button class="icon-btn" data-edit title="Editar">✎</button>
            <button class="icon-btn" data-del title="Eliminar">🗑</button>
          </div>
        </div>
      `;

      card.addEventListener("dragstart", () => {
        draggedId = task.id;
        card.classList.add("dragging");
      });
      card.addEventListener("dragend", () => {
        draggedId = null;
        card.classList.remove("dragging");
      });

      card.querySelectorAll("[data-move]").forEach((btn) => {
        btn.addEventListener("click", () => moveTaskStep(task.id, Number(btn.dataset.move)));
      });
      card.querySelector("[data-edit]").addEventListener("click", () => openModal(task));
      card.querySelector("[data-del]").addEventListener("click", () => deleteTask(task.id));

      cols[task.status].appendChild(card);
    });

    ["todo", "doing", "done"].forEach((st) => {
      const c = document.getElementById(`count-${st}`);
      if (c) c.textContent = counts[st];
    });
  }

  function moveTaskStep(id, dir) {
    const order = ["todo", "doing", "done"];
    const task = tasks.find((t) => t.id === id);
    if (!task) return;
    const nextIdx = order.indexOf(task.status) + dir;
    if (nextIdx >= 0 && nextIdx < order.length) {
      task.status = order[nextIdx];
      save();
      render();
    }
  }

  function deleteTask(id) {
    tasks = tasks.filter((t) => t.id !== id);
    save();
    render();
    toast("Tarea eliminada");
  }

  function openModal(task = null) {
    document.getElementById("taskModalTitle").textContent = task ? "Editar tarea" : "Nueva tarea";
    document.getElementById("taskIdInput").value = task ? task.id : "";
    document.getElementById("taskTitleInput").value = task ? task.title : "";
    document.getElementById("taskDescInput").value = task ? task.desc : "";
    document.getElementById("taskStatusInput").value = task ? task.status : "todo";
    document.getElementById("taskPriorityInput").value = task ? task.priority : "media";
    document.getElementById("taskTagInput").value = task ? task.tag : "";
    document.getElementById("taskDueInput").value = task ? task.due : "";
    document.getElementById("taskModal").classList.remove("hidden");
    document.getElementById("taskTitleInput").focus();
  }

  function closeModal() {
    document.getElementById("taskModal").classList.add("hidden");
  }

  function init() {
    document.getElementById("addTaskBtn").addEventListener("click", () => openModal());
    document.getElementById("kanbanSearch").addEventListener("input", render);
    document.getElementById("kanbanPriorityFilter").addEventListener("change", render);

    document.getElementById("taskForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = document.getElementById("taskIdInput").value;
      const payload = {
        id: id || "t_" + Date.now(),
        title: document.getElementById("taskTitleInput").value.trim(),
        desc: document.getElementById("taskDescInput").value.trim(),
        status: document.getElementById("taskStatusInput").value,
        priority: document.getElementById("taskPriorityInput").value,
        tag: document.getElementById("taskTagInput").value.trim(),
        due: document.getElementById("taskDueInput").value,
      };
      if (!payload.title) return;

      if (id) {
        tasks = tasks.map((t) => (t.id === id ? payload : t));
        toast("Tarea actualizada");
      } else {
        tasks.unshift(payload);
        toast("Tarea creada");
      }
      save();
      render();
      closeModal();
    });

    document.querySelectorAll(".kanban-list").forEach((list) => {
      list.addEventListener("dragover", (e) => {
        e.preventDefault();
        list.classList.add("drag-over");
      });
      list.addEventListener("dragleave", () => list.classList.remove("drag-over"));
      list.addEventListener("drop", (e) => {
        e.preventDefault();
        list.classList.remove("drag-over");
        if (!draggedId) return;
        const task = tasks.find((t) => t.id === draggedId);
        if (task) {
          task.status = list.dataset.status;
          save();
          render();
        }
      });
    });

    render();
  }

  function getActiveTasks() {
    return tasks.filter((t) => t.status !== "done");
  }

  function getStats() {
    const done = tasks.filter((t) => t.status === "done").length;
    return { pending: tasks.length - done, done, total: tasks.length };
  }

  window.FocusHub.kanban = { init, getActiveTasks, getStats };
})();
