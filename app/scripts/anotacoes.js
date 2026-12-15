(() => {
  const notesStorageKey = "queroestudar.notes";
  const disciplineStorageKey = "queroestudar.disciplines";
  const sortStorageKey = "queroestudar.notes-sort";
  const textPrefsKey = "queroestudar.notes-text-prefs";
  const fontStacks = {
    sans: 'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
    serif: 'Georgia, "Times New Roman", Times, serif',
    mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
    round: 'ui-rounded, "SF Pro Rounded", "Trebuchet MS", Verdana, sans-serif',
    hand: '"Segoe Print", "Bradley Hand", "Chalkboard SE", "Comic Sans MS", cursive'
  };
  const fontSizes = [12, 14, 16, 18, 20, 22, 24, 28, 32, 40];
  const lineSpacings = [1.4, 1.7, 2];
  const defaultFormat = { font: "sans", size: 16, spacing: 1.7 };
  const defaultColor = "#e8a45b";
  const neutralColor = "#b0a397";
  const excerptLength = 170;
  const offlineMessage = "Sem conexão. Não foi possível salvar as alterações no servidor.";

  // UC-005: sem conexão com a internet, a nota não pode ser salva no servidor.
  // Enquanto o protótipo usa apenas o localStorage, mude para false para
  // permitir salvar offline.
  const requireConnection = true;

  const grid = document.querySelector("#notes-grid");
  const filtersContainer = document.querySelector("#notes-filters");
  const searchInput = document.querySelector("#notes-search");
  const searchClearButton = document.querySelector("#notes-search-clear");
  const sortSelect = document.querySelector("#notes-sort");
  const countLabel = document.querySelector("#notes-count");
  const hint = document.querySelector("#notes-hint");
  const statusMessage = document.querySelector("#notes-status");
  const emptyBox = document.querySelector("#notes-empty");
  const emptyTitle = document.querySelector("#notes-empty-title");
  const emptyText = document.querySelector("#notes-empty-text");
  const emptyCreateButton = document.querySelector("#notes-empty-create");
  const emptyClearButton = document.querySelector("#notes-empty-clear");
  const newNoteButton = document.querySelector("#new-note");

  const noteDialog = document.querySelector("#note-dialog");
  const noteDialogEyebrow = document.querySelector("#note-dialog-eyebrow");
  const noteDialogTitle = document.querySelector("#note-dialog-title");
  const noteForm = document.querySelector("#note-form");
  const titleInput = document.querySelector("#note-title");
  const disciplineSelect = document.querySelector("#note-discipline");
  const contentInput = document.querySelector("#note-content");
  const updatedLabel = document.querySelector("#note-updated");
  const counterLabel = document.querySelector("#note-counter");
  const feedback = document.querySelector("#note-form-feedback");
  const deleteButton = document.querySelector("#delete-note");
  const closeDialogButton = document.querySelector("#close-note-dialog");
  const fullscreenButton = document.querySelector("#note-fullscreen");
  const fontSelect = document.querySelector("#note-font");
  const sizeSelect = document.querySelector("#note-size");
  const sizeDownButton = document.querySelector("#note-size-down");
  const sizeUpButton = document.querySelector("#note-size-up");
  const spacingSelect = document.querySelector("#note-spacing");
  const noteScroll = document.querySelector("#note-scroll");
  const notePage = document.querySelector("#note-page");
  const noteToolbar = document.querySelector("#note-toolbar");
  const noteInkCanvas = document.querySelector("#note-ink");
  const noteLiveCanvas = document.querySelector("#note-live");
  const Ink = window.QueroEstudarInk;

  const confirmationDialog = document.querySelector("#confirmation-dialog");
  const confirmationTitle = document.querySelector("#confirmation-title");
  const confirmationMessage = document.querySelector("#confirmation-message");
  const confirmationCancel = document.querySelector("#confirmation-cancel");
  const confirmationDelete = document.querySelector("#confirmation-delete");

  let notes = loadNotes();
  let disciplines = loadDisciplines();
  let activeFilter = "all"; // "all" | "none" | id da disciplina
  let query = "";
  let sortMode = loadSortMode();
  let editingId = null;
  let snapshot = null;
  let confirmationAction = null;
  let toastTimer = null;
  let format = { ...defaultFormat };

  async function hydrateAcademicNotes() {
    if (!window.QueroEstudarApi) return;
    try {
      const data = await window.QueroEstudarApi.academic();
      disciplines = (data.disciplinas || []).map((item) => ({
        id: item.id,
        name: item.name,
        color: normalizeColor(item.color)
      })).sort((first, second) => first.name.localeCompare(second.name, "pt-BR"));
      notes = (data.anotacoes || []).map((item) => ({
        id: item.id,
        title: item.title,
        content: item.content,
        disciplineId: item.disciplineId || null,
        strokes: Ink.sanitizeStrokes(item.strokes),
        format: {
          font: item.font || "sans",
          size: item.font_size || 16,
          spacing: Number(item.line_spacing || 1.7)
        },
        createdAt: item.createdAt,
        updatedAt: item.updatedAt
      }));
      render();
      populateDisciplineSelect();
    } catch (error) {
      statusMessage.hidden = false;
      statusMessage.textContent = "Não foi possível carregar as anotações do servidor.";
      console.error(error);
    }
  }

  // Escrita à mão: caneta, marca-texto e borracha sobre a página de texto.
  const ink = Ink.create({
    scroller: noteScroll,
    page: notePage,
    textarea: contentInput,
    inkCanvas: noteInkCanvas,
    liveCanvas: noteLiveCanvas,
    toolbar: noteToolbar,
    onChange: () => {
      updateCounter();
      if (feedback.textContent !== offlineMessage) {
        setFeedback("");
      }
    },
    confirmClear: (clear) => askConfirmation({
      title: "Apagar o desenho?",
      message: "Todos os traços de caneta e marca-texto desta nota serão removidos. Você ainda poderá desfazer antes de salvar.",
      confirmLabel: "Apagar",
      onConfirm: clear
    })
  });

  /* ---------- utilitários ---------- */

  function createId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function normalizeColor(color) {
    return typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color)
      ? color.toLowerCase()
      : defaultColor;
  }

  function colorToRgb(color) {
    const hex = normalizeColor(color).slice(1);
    return [0, 2, 4].map((index) => parseInt(hex.slice(index, index + 2), 16)).join(", ");
  }

  // Remove acentos e ignora maiúsculas, guardando o índice original de cada
  // caractere para que o destaque da busca caia no lugar certo do texto.
  function fold(text) {
    let normalized = "";
    const map = [];
    for (let index = 0; index < text.length; index += 1) {
      const piece = text[index]
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
      for (let offset = 0; offset < piece.length; offset += 1) {
        map.push(index);
      }
      normalized += piece;
    }
    return { normalized, map };
  }

  function searchTerms() {
    return fold(query).normalized.split(/\s+/).filter(Boolean);
  }

  function findRanges(text, terms) {
    if (!terms.length || !text) {
      return [];
    }
    const { normalized, map } = fold(text);
    const ranges = [];
    terms.forEach((term) => {
      let from = 0;
      let position = normalized.indexOf(term, from);
      while (position !== -1) {
        ranges.push([map[position], map[position + term.length - 1] + 1]);
        from = position + term.length;
        position = normalized.indexOf(term, from);
      }
    });
    ranges.sort((first, second) => first[0] - second[0]);
    return ranges.reduce((merged, range) => {
      const last = merged[merged.length - 1];
      if (last && range[0] <= last[1]) {
        last[1] = Math.max(last[1], range[1]);
      } else {
        merged.push([...range]);
      }
      return merged;
    }, []);
  }

  function appendHighlighted(element, text, terms) {
    const ranges = findRanges(text, terms);
    let cursor = 0;
    ranges.forEach(([start, end]) => {
      if (start > cursor) {
        element.append(document.createTextNode(text.slice(cursor, start)));
      }
      const mark = document.createElement("mark");
      mark.textContent = text.slice(start, end);
      element.append(mark);
      cursor = end;
    });
    if (cursor < text.length) {
      element.append(document.createTextNode(text.slice(cursor)));
    }
  }

  function formatUpdated(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
      return "";
    }
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dateStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const difference = Math.round((todayStart - dateStart) / 86400000);
    const time = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(date);
    if (difference === 0) {
      return `Hoje, ${time}`;
    }
    if (difference === 1) {
      return `Ontem, ${time}`;
    }
    return new Intl.DateTimeFormat("pt-BR", {
      day: "numeric",
      month: "short",
      year: date.getFullYear() === now.getFullYear() ? undefined : "numeric"
    }).format(date);
  }

  /* ---------- armazenamento ---------- */

  function loadNotes() {
    try {
      const saved = JSON.parse(localStorage.getItem(notesStorageKey) || "[]");
      if (!Array.isArray(saved)) {
        throw new Error("Formato inválido.");
      }
      return saved
        .filter((item) =>
          item &&
          typeof item.id === "string" &&
          typeof item.title === "string" &&
          typeof item.content === "string"
        )
        .map((item) => ({
          id: item.id,
          title: item.title,
          content: item.content,
          disciplineId: typeof item.disciplineId === "string" ? item.disciplineId : null,
          strokes: Ink.sanitizeStrokes(item.strokes),
          format: item.format ? sanitizeFormat(item.format) : null,
          createdAt: typeof item.createdAt === "string" ? item.createdAt : item.updatedAt,
          updatedAt: typeof item.updatedAt === "string" ? item.updatedAt : new Date().toISOString()
        }));
    } catch (error) {
      statusMessage.hidden = false;
      statusMessage.textContent = "Não foi possível carregar as anotações.";
      console.error("Erro ao carregar anotações:", error);
      return [];
    }
  }

  function persistNotes(nextNotes) {
    notes = nextNotes;
    if (window.QueroEstudarApi) {
      window.QueroEstudarApi.syncAcademic({ anotacoes: nextNotes, disciplinas: disciplines })
        .then(() => {
          statusMessage.hidden = true;
          statusMessage.textContent = "";
        })
        .catch((error) => {
          statusMessage.hidden = false;
          statusMessage.textContent = "Não foi possível salvar as anotações no servidor.";
          console.error(error);
        });
      return true;
    }
    return false;
  }

  function loadDisciplines() {
    try {
      const saved = JSON.parse(localStorage.getItem(disciplineStorageKey) || "[]");
      if (!Array.isArray(saved)) {
        return [];
      }
      return saved
        .filter((item) => item && typeof item.id === "string" && typeof item.name === "string")
        .map((item) => ({ id: item.id, name: item.name, color: normalizeColor(item.color) }))
        .sort((first, second) => first.name.localeCompare(second.name, "pt-BR"));
    } catch (error) {
      console.error("Erro ao carregar disciplinas:", error);
      return [];
    }
  }

  function loadSortMode() {
    const saved = localStorage.getItem(sortStorageKey);
    return ["recent", "oldest", "title"].includes(saved) ? saved : "recent";
  }

  function findDiscipline(id) {
    return id ? disciplines.find((discipline) => discipline.id === id) || null : null;
  }

  /* ---------- formatação do texto ---------- */

  function sanitizeFormat(value) {
    const source = value && typeof value === "object" ? value : {};
    return {
      font: Object.prototype.hasOwnProperty.call(fontStacks, source.font) ? source.font : defaultFormat.font,
      size: fontSizes.includes(Number(source.size)) ? Number(source.size) : defaultFormat.size,
      spacing: lineSpacings.includes(Number(source.spacing)) ? Number(source.spacing) : defaultFormat.spacing
    };
  }

  function loadTextPrefs() {
    try {
      return sanitizeFormat(JSON.parse(localStorage.getItem(textPrefsKey) || "{}"));
    } catch (error) {
      return { ...defaultFormat };
    }
  }

  function applyFormat() {
    contentInput.style.fontFamily = fontStacks[format.font];
    contentInput.style.fontSize = `${format.size}px`;
    contentInput.style.lineHeight = String(format.spacing);
    fontSelect.value = format.font;
    sizeSelect.value = String(format.size);
    spacingSelect.value = String(format.spacing);
    const sizeIndex = fontSizes.indexOf(format.size);
    sizeDownButton.disabled = sizeIndex <= 0;
    sizeUpButton.disabled = sizeIndex >= fontSizes.length - 1;
    ink.layout();
  }

  function changeFormat(changes) {
    format = sanitizeFormat({ ...format, ...changes });
    applyFormat();
    if (window.QueroEstudarApi) {
      window.QueroEstudarApi.put("/api/preferencias", {
        noteSort: sortMode,
        noteFont: format.font,
        noteFontSize: format.size,
        noteLineSpacing: format.spacing
      }).catch((error) => console.error("Erro ao salvar preferências do texto:", error));
    }
  }

  function stepSize(direction) {
    const next = fontSizes[fontSizes.indexOf(format.size) + direction];
    if (next) {
      changeFormat({ size: next });
    }
  }

  /* ---------- tela cheia ---------- */

  function syncFullscreenButton(on) {
    fullscreenButton.setAttribute("aria-pressed", String(on));
    const label = on ? "Sair da tela cheia" : "Tela cheia";
    fullscreenButton.setAttribute("aria-label", label);
    fullscreenButton.title = label;
  }

  function setFullscreen(on) {
    noteDialog.classList.toggle("note-dialog--full", on);
    syncFullscreenButton(on);
    // Em navegadores que permitem, ocupa a tela inteira; senão o editor apenas se expande na janela.
    if (on && typeof noteDialog.requestFullscreen === "function" && !document.fullscreenElement) {
      noteDialog.requestFullscreen().catch(() => {});
    } else if (!on && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    ink.layout();
  }

  /* ---------- listagem ---------- */

  function matchesFilter(note) {
    if (activeFilter === "all") {
      return true;
    }
    if (activeFilter === "none") {
      return !findDiscipline(note.disciplineId);
    }
    return note.disciplineId === activeFilter;
  }

  function matchesQuery(note, terms) {
    if (!terms.length) {
      return true;
    }
    const discipline = findDiscipline(note.disciplineId);
    const haystack = fold(`${note.title}\n${note.content}\n${discipline ? discipline.name : ""}`).normalized;
    return terms.every((term) => haystack.includes(term));
  }

  function sortNotes(list) {
    const sorted = [...list];
    if (sortMode === "title") {
      sorted.sort((first, second) => first.title.localeCompare(second.title, "pt-BR", { sensitivity: "base" }));
    } else if (sortMode === "oldest") {
      sorted.sort((first, second) => first.updatedAt.localeCompare(second.updatedAt));
    } else {
      sorted.sort((first, second) => second.updatedAt.localeCompare(first.updatedAt));
    }
    return sorted;
  }

  function buildExcerpt(note, terms) {
    const text = note.content.replace(/\s+/g, " ").trim();
    if (!text) {
      return "";
    }
    let start = 0;
    const ranges = findRanges(text, terms);
    if (ranges.length && ranges[0][0] > 60) {
      start = ranges[0][0] - 40;
      const nextSpace = text.indexOf(" ", start);
      if (nextSpace !== -1 && nextSpace - start < 15) {
        start = nextSpace + 1;
      }
    }
    const end = start + excerptLength;
    return `${start > 0 ? "… " : ""}${text.slice(start, end).trimEnd()}${end < text.length ? "…" : ""}`;
  }

  function createCard(note, terms) {
    const discipline = findDiscipline(note.disciplineId);
    const color = discipline ? discipline.color : neutralColor;

    const card = document.createElement("article");
    card.className = "note-card";
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `Abrir anotação ${note.title || "sem título"}`);
    card.style.setProperty("--note-color", color);
    card.style.setProperty("--note-rgb", colorToRgb(color));

    const heading = document.createElement("h2");
    appendHighlighted(heading, note.title || "Sem título", terms);

    const hasInk = note.strokes.length > 0;
    const excerpt = document.createElement("p");
    excerpt.className = "note-card-excerpt";
    const excerptText = buildExcerpt(note, terms);
    if (excerptText) {
      appendHighlighted(excerpt, excerptText, terms);
    } else if (!hasInk) {
      excerpt.classList.add("note-card-excerpt--empty");
      excerpt.textContent = "Nota sem conteúdo.";
    }

    let preview = null;
    if (hasInk) {
      preview = document.createElement("canvas");
      preview.className = "note-card-ink";
      preview.setAttribute("role", "img");
      preview.setAttribute("aria-label", "Prévia do desenho da nota");
      Ink.drawThumbnail(preview, note.strokes);
    }

    const footer = document.createElement("div");
    footer.className = "note-card-footer";
    const chip = document.createElement("span");
    chip.className = "note-chip";
    const dot = document.createElement("span");
    dot.className = "note-chip-dot";
    dot.setAttribute("aria-hidden", "true");
    const chipName = document.createElement("span");
    chipName.className = "note-chip-name";
    appendHighlighted(chipName, discipline ? discipline.name : "Sem disciplina", terms);
    chip.append(dot, chipName);
    const time = document.createElement("time");
    time.dateTime = note.updatedAt;
    time.textContent = formatUpdated(note.updatedAt);
    footer.append(chip, time);

    card.append(heading);
    if (excerptText || !hasInk) {
      card.append(excerpt);
    }
    if (preview) {
      card.append(preview);
    }
    card.append(footer);
    card.addEventListener("click", () => openEditor(note.id));
    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openEditor(note.id);
      }
    });
    return card;
  }

  function renderFilters() {
    if (activeFilter !== "all" && activeFilter !== "none" && !findDiscipline(activeFilter)) {
      activeFilter = "all";
    }
    const withoutDiscipline = notes.filter((note) => !findDiscipline(note.disciplineId)).length;
    const items = [{ id: "all", name: "Todas", color: null, count: notes.length }];
    disciplines.forEach((discipline) => {
      items.push({
        id: discipline.id,
        name: discipline.name,
        color: discipline.color,
        count: notes.filter((note) => note.disciplineId === discipline.id).length
      });
    });
    if (withoutDiscipline > 0 && disciplines.length > 0) {
      items.push({ id: "none", name: "Sem disciplina", color: neutralColor, count: withoutDiscipline });
    }
    if (activeFilter === "none" && withoutDiscipline === 0) {
      activeFilter = "all";
    }

    filtersContainer.replaceChildren();
    filtersContainer.hidden = items.length <= 1;
    items.forEach((item) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "notes-filter";
      button.setAttribute("aria-pressed", String(activeFilter === item.id));
      if (item.color) {
        button.style.setProperty("--note-color", item.color);
        const dot = document.createElement("span");
        dot.className = "note-chip-dot";
        dot.setAttribute("aria-hidden", "true");
        button.append(dot);
      }
      const name = document.createElement("span");
      name.textContent = item.name;
      const count = document.createElement("small");
      count.textContent = String(item.count);
      button.append(name, count);
      button.addEventListener("click", () => {
        activeFilter = item.id;
        render();
      });
      filtersContainer.append(button);
    });
  }

  function render() {
    const terms = searchTerms();
    renderFilters();
    hint.hidden = disciplines.length > 0;
    searchClearButton.hidden = query.length === 0;

    const visible = sortNotes(notes.filter((note) => matchesFilter(note) && matchesQuery(note, terms)));
    grid.replaceChildren(...visible.map((note) => createCard(note, terms)));

    if (notes.length === 0) {
      countLabel.textContent = "";
    } else if (visible.length === notes.length) {
      countLabel.textContent = notes.length === 1 ? "1 anotação" : `${notes.length} anotações`;
    } else {
      countLabel.textContent = `Mostrando ${visible.length} de ${notes.length} anotações`;
    }

    const isFiltering = query.length > 0 || activeFilter !== "all";
    emptyBox.hidden = visible.length > 0;
    grid.hidden = visible.length === 0;
    if (visible.length === 0) {
      if (notes.length === 0) {
        emptyTitle.textContent = "Nenhuma anotação ainda";
        emptyText.textContent = "Crie sua primeira nota para guardar resumos e lembretes das aulas.";
      } else {
        emptyTitle.textContent = "Nada encontrado";
        emptyText.textContent = "Nenhuma anotação corresponde à busca ou ao filtro selecionado.";
      }
      emptyCreateButton.hidden = isFiltering && notes.length > 0;
      emptyClearButton.hidden = !isFiltering;
    }
  }

  /* ---------- editor ---------- */

  function currentValues() {
    return {
      title: titleInput.value,
      disciplineId: disciplineSelect.value,
      content: contentInput.value,
      strokes: JSON.stringify(ink.getStrokes()),
      format: JSON.stringify(format)
    };
  }

  function isDirty() {
    if (!snapshot) {
      return false;
    }
    const values = currentValues();
    return values.title !== snapshot.title ||
      values.disciplineId !== snapshot.disciplineId ||
      values.content !== snapshot.content ||
      values.strokes !== snapshot.strokes ||
      values.format !== snapshot.format;
  }

  function setFeedback(message) {
    feedback.hidden = !message;
    feedback.textContent = message || "";
  }

  function updateCounter() {
    const length = contentInput.value.length;
    const strokeCount = ink.getStrokes().length;
    const characters = length === 1 ? "1 caractere" : `${length} caracteres`;
    counterLabel.textContent = strokeCount
      ? `${characters} · ${strokeCount === 1 ? "1 traço" : `${strokeCount} traços`}`
      : characters;
  }

  function fillDisciplineOptions(selectedId) {
    disciplineSelect.replaceChildren();
    const none = document.createElement("option");
    none.value = "";
    none.textContent = disciplines.length ? "Sem disciplina" : "Sem disciplina (cadastre em Horários)";
    disciplineSelect.append(none);
    disciplines.forEach((discipline) => {
      const option = document.createElement("option");
      option.value = discipline.id;
      option.textContent = discipline.name;
      disciplineSelect.append(option);
    });
    disciplineSelect.value = findDiscipline(selectedId) ? selectedId : "";
  }

  function openEditor(noteId) {
    const note = noteId ? notes.find((item) => item.id === noteId) : null;
    editingId = note ? note.id : null;
    disciplines = loadDisciplines();

    noteDialogEyebrow.textContent = note ? "Editando nota" : "Espaço de anotações";
    noteDialogTitle.textContent = note ? "Editar nota" : "Nova nota";
    titleInput.value = note ? note.title : "";
    contentInput.value = note ? note.content : "";
    ink.setStrokes(note ? note.strokes : []);
    ink.setTool("text");
    // Notas antigas mantêm o visual original; notas novas usam a última formatação escolhida.
    format = note ? (note.format || { ...defaultFormat }) : loadTextPrefs();
    applyFormat();
    // Nova nota já nasce na disciplina do filtro ativo.
    const preselected = note
      ? note.disciplineId
      : (activeFilter !== "all" && activeFilter !== "none" ? activeFilter : "");
    fillDisciplineOptions(preselected);
    deleteButton.hidden = !note;
    updatedLabel.textContent = note ? `Última edição: ${formatUpdated(note.updatedAt)}` : "Nova nota";
    updateCounter();
    setFeedback(requireConnection && !navigator.onLine ? offlineMessage : "");
    snapshot = currentValues();

    if (!noteDialog.open) {
      noteDialog.showModal();
    }
    noteScroll.scrollTop = 0;
    ink.layout();
    (note ? contentInput : titleInput).focus({ preventScroll: true });
  }

  function closeEditor() {
    snapshot = null;
    editingId = null;
    if (noteDialog.classList.contains("note-dialog--full")) {
      setFullscreen(false);
    }
    if (noteDialog.open) {
      noteDialog.close();
    }
  }

  function askConfirmation({ title, message, confirmLabel, onConfirm }) {
    confirmationTitle.textContent = title;
    confirmationMessage.textContent = message;
    confirmationDelete.textContent = confirmLabel;
    confirmationAction = onConfirm;
    confirmationDialog.showModal();
  }

  function requestCloseEditor() {
    if (!isDirty()) {
      closeEditor();
      return;
    }
    askConfirmation({
      title: "Descartar alterações?",
      message: "Você tem alterações que ainda não foram salvas nesta nota.",
      confirmLabel: "Descartar",
      onConfirm: closeEditor
    });
  }

  function showToast(message) {
    let toast = document.querySelector(".notes-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "notes-toast";
      toast.setAttribute("role", "status");
      document.body.append(toast);
    }
    toast.textContent = message;
    toast.classList.add("notes-toast--visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("notes-toast--visible"), 2200);
  }

  function saveNote() {
    const title = titleInput.value.trim();
    if (!title) {
      setFeedback("Informe um título para a nota.");
      titleInput.focus();
      return;
    }
    if (requireConnection && !navigator.onLine) {
      setFeedback(offlineMessage);
      return;
    }

    const now = new Date().toISOString();
    const disciplineId = disciplineSelect.value || null;
    const content = contentInput.value;
    const strokes = ink.getStrokes();
    const noteFormat = { ...format };
    let nextNotes;
    if (editingId) {
      nextNotes = notes.map((note) =>
        note.id === editingId ? { ...note, title, content, disciplineId, strokes, format: noteFormat, updatedAt: now } : note
      );
    } else {
      nextNotes = [{ id: createId(), title, content, disciplineId, strokes, format: noteFormat, createdAt: now, updatedAt: now }, ...notes];
    }

    if (!persistNotes(nextNotes)) {
      setFeedback("Não foi possível salvar a nota neste navegador. Verifique o espaço de armazenamento.");
      return;
    }
    notes = nextNotes;
    closeEditor();
    render();
    showToast("Nota salva.");
  }

  function deleteCurrentNote() {
    const note = notes.find((item) => item.id === editingId);
    if (!note) {
      return;
    }
    askConfirmation({
      title: "Excluir nota?",
      message: `A nota "${note.title}" será removida permanentemente.`,
      confirmLabel: "Excluir",
      onConfirm: () => {
        const nextNotes = notes.filter((item) => item.id !== note.id);
        if (!persistNotes(nextNotes)) {
          setFeedback("Não foi possível excluir a nota neste navegador.");
          return;
        }
        notes = nextNotes;
        closeEditor();
        render();
        showToast("Nota excluída.");
      }
    });
  }

  /* ---------- eventos ---------- */

  newNoteButton.addEventListener("click", () => openEditor(null));
  emptyCreateButton.addEventListener("click", () => openEditor(null));

  function clearFilters() {
    query = "";
    searchInput.value = "";
    activeFilter = "all";
    render();
  }

  emptyClearButton.addEventListener("click", clearFilters);

  searchInput.addEventListener("input", () => {
    query = searchInput.value.trim();
    render();
  });
  searchClearButton.addEventListener("click", () => {
    query = "";
    searchInput.value = "";
    render();
    searchInput.focus();
  });

  sortSelect.value = sortMode;
  sortSelect.addEventListener("change", () => {
    sortMode = sortSelect.value;
    if (window.QueroEstudarApi) {
      window.QueroEstudarApi.put("/api/preferencias", { notesSort: sortMode })
        .catch((error) => console.error("Erro ao salvar ordenação:", error));
    }
    render();
  });

  noteForm.addEventListener("submit", (event) => {
    event.preventDefault();
    saveNote();
  });
  contentInput.addEventListener("input", updateCounter);
  [titleInput, contentInput, disciplineSelect].forEach((field) => {
    field.addEventListener("input", () => {
      if (feedback.textContent !== offlineMessage) {
        setFeedback("");
      }
    });
  });
  fontSelect.addEventListener("change", () => changeFormat({ font: fontSelect.value }));
  sizeSelect.addEventListener("change", () => changeFormat({ size: sizeSelect.value }));
  spacingSelect.addEventListener("change", () => changeFormat({ spacing: spacingSelect.value }));
  sizeDownButton.addEventListener("click", () => stepSize(-1));
  sizeUpButton.addEventListener("click", () => stepSize(1));
  fullscreenButton.addEventListener("click", () => {
    setFullscreen(!noteDialog.classList.contains("note-dialog--full"));
  });
  // Esc fora do navegador (saiu da tela cheia pelo sistema): mantém o botão em sincronia.
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement && noteDialog.classList.contains("note-dialog--full")) {
      noteDialog.classList.remove("note-dialog--full");
      syncFullscreenButton(false);
      ink.layout();
    }
  });
  deleteButton.addEventListener("click", deleteCurrentNote);
  closeDialogButton.addEventListener("click", requestCloseEditor);
  noteDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    requestCloseEditor();
  });
  noteDialog.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      noteForm.requestSubmit();
    }
  });

  confirmationCancel.addEventListener("click", () => {
    confirmationAction = null;
    confirmationDialog.close();
  });
  confirmationDelete.addEventListener("click", () => {
    const action = confirmationAction;
    confirmationAction = null;
    confirmationDialog.close();
    if (action) {
      action();
    }
  });

  window.addEventListener("offline", () => {
    if (requireConnection && noteDialog.open) {
      setFeedback(offlineMessage);
    }
  });
  window.addEventListener("online", () => {
    if (noteDialog.open && feedback.textContent === offlineMessage) {
      setFeedback("");
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key === notesStorageKey) {
      notes = loadNotes();
      render();
    } else if (event.key === disciplineStorageKey) {
      disciplines = loadDisciplines();
      render();
    }
  });

  render();
  hydrateAcademicNotes();
})();
