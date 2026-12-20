(function () {
  const { storage, toast, escapeHtml, emit } = window.FocusHub;

  const DEFAULT_DECKS = [
    {
      id: "d1",
      name: "Desarrollo Web",
      cards: [
        { id: "c1", front: "¿Qué hace HTML en una web?", back: "Define la estructura y el contenido semántico (títulos, párrafos, enlaces, formularios).", status: "new" },
        { id: "c2", front: "¿Por qué GitHub Pages solo admite sitios estáticos?", back: "Porque sirve archivos directamente al navegador sin ejecutar servidores backend (PHP, Python, SQL).", status: "new" },
        { id: "c3", front: "¿Qué API permite guardar datos en el navegador sin servidor?", back: "localStorage (almacenamiento clave-valor persistente por dominio).", status: "mastered" },
      ],
    },
    {
      id: "d2",
      name: "Vocabulario Inglés",
      cards: [
        { id: "c4", front: "Resilient", back: "Resiliente; capaz de recuperarse rápidamente ante dificultades.", status: "new" },
        { id: "c5", front: "Seamless", back: "Fluido, sin interrupciones ni fisuras.", status: "review" },
      ],
    },
  ];

  let decks = storage.get("flashcards_decks", DEFAULT_DECKS);
  let activeDeckId = decks[0]?.id || null;
  let currentIndex = 0;
  let manageMode = false;
  let isFlipped = false;

  function save() {
    storage.set("flashcards_decks", decks);
    emit("data:changed");
  }

  function getDeck() {
    return decks.find((d) => d.id === activeDeckId) || decks[0] || null;
  }

  function getFilteredCards(deck) {
    if (!deck) return [];
    const onlyReview = document.getElementById("onlyReviewCheckbox")?.checked;
    return onlyReview ? deck.cards.filter((c) => c.status !== "mastered") : deck.cards;
  }

  function renderDecks() {
    const list = document.getElementById("deckList");
    list.innerHTML = "";
    decks.forEach((d) => {
      const mastered = d.cards.filter((c) => c.status === "mastered").length;
      const item = document.createElement("div");
      item.className = `deck-item ${d.id === activeDeckId ? "active" : ""}`;
      item.innerHTML = `
        <div class="deck-item-info">
          <strong>${escapeHtml(d.name)}</strong>
          <span>${d.cards.length} tarjetas · ${mastered} dominadas</span>
        </div>
        ${decks.length > 1 ? `<button class="icon-btn" data-del-deck="${d.id}" title="Eliminar mazo">✕</button>` : ""}
      `;
      item.addEventListener("click", (e) => {
        if (e.target.closest("[data-del-deck]")) return;
        activeDeckId = d.id;
        currentIndex = 0;
        isFlipped = false;
        render();
      });
      const delBtn = item.querySelector("[data-del-deck]");
      if (delBtn) {
        delBtn.addEventListener("click", () => {
          decks = decks.filter((x) => x.id !== d.id);
          activeDeckId = decks[0]?.id || null;
          currentIndex = 0;
          save();
          render();
          toast("Mazo eliminado");
        });
      }
      list.appendChild(item);
    });
  }

  function renderStage() {
    const deck = getDeck();
    if (!deck) return;
    activeDeckId = deck.id;

    document.getElementById("currentDeckTitle").textContent = deck.name;
    const mastered = deck.cards.filter((c) => c.status === "mastered").length;
    document.getElementById("deckStatsLabel").textContent = `${deck.cards.length} tarjetas · ${mastered} dominadas`;

    document.getElementById("flashStudyView").classList.toggle("hidden", manageMode);
    document.getElementById("flashManageView").classList.toggle("hidden", !manageMode);
    document.getElementById("toggleFlashModeBtn").textContent = manageMode ? "Volver a estudiar" : "Gestionar tarjetas";

    if (manageMode) {
      const wrap = document.getElementById("cardsManageList");
      wrap.innerHTML = deck.cards.length ? "" : `<p class="muted-text">Este mazo aún no tiene tarjetas.</p>`;
      deck.cards.forEach((c) => {
        const row = document.createElement("div");
        row.className = "manage-card-row";
        row.innerHTML = `
          <div>
            <strong>${escapeHtml(c.front)}</strong>
            <p class="muted-text">${escapeHtml(c.back)}</p>
          </div>
          <div class="task-crud-btns">
            <button class="icon-btn" data-edit-c="${c.id}">✎</button>
            <button class="icon-btn" data-del-c="${c.id}">🗑</button>
          </div>
        `;
        row.querySelector("[data-edit-c]").addEventListener("click", () => openCardModal(c));
        row.querySelector("[data-del-c]").addEventListener("click", () => {
          deck.cards = deck.cards.filter((x) => x.id !== c.id);
          save();
          render();
          toast("Tarjeta eliminada");
        });
        wrap.appendChild(row);
      });
      return;
    }

    const cards = getFilteredCards(deck);
    const inner = document.getElementById("flashcardInner");
    inner.classList.toggle("flipped", isFlipped);

    if (!cards.length) {
      document.getElementById("studyCounter").textContent = "0 / 0";
      document.getElementById("studyProgressBar").style.width = "100%";
      document.getElementById("cardFrontText").textContent = "¡Genial! No quedan tarjetas pendientes aquí.";
      document.getElementById("cardBackText").textContent = "Desactiva el filtro o añade nuevas tarjetas.";
      return;
    }

    if (currentIndex >= cards.length) currentIndex = 0;
    const card = cards[currentIndex];
    document.getElementById("studyCounter").textContent = `Tarjeta ${currentIndex + 1} de ${cards.length}`;
    document.getElementById("studyProgressBar").style.width = `${Math.round(((currentIndex + 1) / cards.length) * 100)}%`;
    document.getElementById("cardFrontText").textContent = card.front;
    document.getElementById("cardBackText").textContent = card.back;
  }

  function flipCard() {
    isFlipped = !isFlipped;
    document.getElementById("flashcardInner").classList.toggle("flipped", isFlipped);
  }

  function rateCurrent(status) {
    const deck = getDeck();
    const cards = getFilteredCards(deck);
    if (!cards.length) return;
    cards[currentIndex].status = status;
    save();
    isFlipped = false;
    currentIndex = (currentIndex + 1) % Math.max(1, getFilteredCards(deck).length);
    render();
  }

  function openCardModal(card = null) {
    document.getElementById("cardModalTitle").textContent = card ? "Editar tarjeta" : "Nueva tarjeta";
    document.getElementById("editCardId").value = card ? card.id : "";
    document.getElementById("cardFrontInput").value = card ? card.front : "";
    document.getElementById("cardBackInput").value = card ? card.back : "";
    document.getElementById("cardModal").classList.remove("hidden");
    document.getElementById("cardFrontInput").focus();
  }

  function render() {
    renderDecks();
    renderStage();
  }

  function init() {
    document.getElementById("flashcardScene").addEventListener("click", flipCard);
    document.getElementById("onlyReviewCheckbox").addEventListener("change", () => {
      currentIndex = 0;
      isFlipped = false;
      renderStage();
    });
    document.getElementById("toggleFlashModeBtn").addEventListener("click", () => {
      manageMode = !manageMode;
      renderStage();
    });
    document.getElementById("shuffleCardsBtn").addEventListener("click", () => {
      const deck = getDeck();
      if (!deck) return;
      for (let i = deck.cards.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck.cards[i], deck.cards[j]] = [deck.cards[j], deck.cards[i]];
      }
      currentIndex = 0;
      isFlipped = false;
      save();
      renderStage();
      toast("Tarjetas mezcladas");
    });

    document.getElementById("newDeckBtn").addEventListener("click", () => {
      const name = prompt("Nombre del nuevo mazo:");
      if (!name || !name.trim()) return;
      const newDeck = { id: "d_" + Date.now(), name: name.trim(), cards: [] };
      decks.push(newDeck);
      activeDeckId = newDeck.id;
      currentIndex = 0;
      save();
      render();
      toast("Mazo creado");
    });

    document.getElementById("newCardBtn").addEventListener("click", () => openCardModal());

    document.getElementById("cardForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const deck = getDeck();
      if (!deck) return;
      const editId = document.getElementById("editCardId").value;
      const front = document.getElementById("cardFrontInput").value.trim();
      const back = document.getElementById("cardBackInput").value.trim();
      if (!front || !back) return;

      if (editId) {
        const card = deck.cards.find((c) => c.id === editId);
        if (card) { card.front = front; card.back = back; }
        toast("Tarjeta actualizada");
      } else {
        deck.cards.push({ id: "c_" + Date.now(), front, back, status: "new" });
        toast("Tarjeta añadida");
      }
      save();
      document.getElementById("cardModal").classList.add("hidden");
      render();
    });

    document.querySelectorAll("[data-rate]").forEach((btn) => {
      btn.addEventListener("click", () => rateCurrent(btn.dataset.rate));
    });

    document.addEventListener("keydown", (e) => {
      const viewActive = document.getElementById("view-flashcards").classList.contains("active");
      const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName);
      if (!viewActive || manageMode || typing) return;
      if (e.code === "Space") { e.preventDefault(); flipCard(); }
      if (e.key === "1") rateCurrent("review");
      if (e.key === "2") rateCurrent("good");
      if (e.key === "3") rateCurrent("mastered");
    });

    render();
  }

  function getStats() {
    let total = 0, mastered = 0;
    decks.forEach((d) => {
      total += d.cards.length;
      mastered += d.cards.filter((c) => c.status === "mastered").length;
    });
    return { total, mastered };
  }

  window.FocusHub.flashcards = { init, getStats };
})();
