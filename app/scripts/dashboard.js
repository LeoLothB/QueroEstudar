(() => {
  const eventStorageKey = "queroestudar.calendar-events";
  const scheduleStorageKey = "queroestudar.class-schedules";
  const disciplineStorageKey = "queroestudar.disciplines";
  const notesStorageKey = "queroestudar.notes";
  const libraryNotificationsKey = "queroestudar.library-notifications";
  const libraryDatabaseName = "queroestudar.library";
  const libraryDatabaseVersion = 1;
  const shelfLimit = 8;

  const greeting = document.querySelector("#dashboard-greeting");
  const dateLabel = document.querySelector("#dashboard-date");
  const eventsContainer = document.querySelector("#dashboard-events");
  const eventsEmpty = document.querySelector("#dashboard-events-empty");
  const monthLabel = document.querySelector("#dashboard-month");
  const calendarLink = document.querySelector("#dashboard-calendar-link");
  const miniCalendar = document.querySelector("#dashboard-mini-calendar");
  const todayDateLabel = document.querySelector("#dashboard-today-date");
  const todaySchedule = document.querySelector("#dashboard-today-schedule");
  const todayEmpty = document.querySelector("#dashboard-today-empty");
  const notesContainer = document.querySelector("#dashboard-notes");
  const notesEmpty = document.querySelector("#dashboard-notes-empty");
  const libraryContainer = document.querySelector("#dashboard-library");
  const libraryEmpty = document.querySelector("#dashboard-library-empty");
  const statusMessage = document.querySelector("#dashboard-status");

  let libraryDatabasePromise;
  let warnings = [];

  function setStatus(message) {
    statusMessage.textContent = message;
    statusMessage.hidden = !message;
  }

  function readStoredArray(key, label) {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "[]");
      if (!Array.isArray(saved)) {
        throw new Error("Formato de dados inválido.");
      }
      return saved;
    } catch (error) {
      console.error(`Erro ao carregar ${label}:`, error);
      warnings.push(`Não foi possível carregar ${label}.`);
      return [];
    }
  }

  function dateKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  function parseDateKey(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return null;
    }
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
      ? date
      : null;
  }

  function capitalize(value) {
    return value.charAt(0).toLocaleUpperCase("pt-BR") + value.slice(1);
  }

  function formatDate(date, options) {
    return new Intl.DateTimeFormat("pt-BR", options).format(date);
  }

  function formatStoredDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return "";
    }
    const now = new Date();
    const isToday = date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate();
    return isToday
      ? "Hoje"
      : formatDate(date, { day: "numeric", month: "short" }).replace(".", "");
  }

  function eventDateHref(date) {
    return `calendario.html?view=month&date=${encodeURIComponent(date)}`;
  }

  function renderEvents(events, now) {
    const todayKey = dateKey(now);
    const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const upcoming = events
      .filter((event) => {
        if (!parseDateKey(event.date) || event.date < todayKey) {
          return false;
        }
        return event.date !== todayKey || !event.time || event.time >= currentTime;
      })
      .sort((first, second) =>
        first.date.localeCompare(second.date) ||
        (first.time || "").localeCompare(second.time || "") ||
        first.title.localeCompare(second.title, "pt-BR")
      )
      .slice(0, 5);

    eventsContainer.replaceChildren();
    upcoming.forEach((event) => {
      const date = parseDateKey(event.date);
      const item = document.createElement("a");
      item.className = "dashboard-event-item";
      item.href = eventDateHref(event.date);
      item.setAttribute("aria-label", `${capitalize(formatDate(date, {
        weekday: "long",
        day: "numeric",
        month: "long"
      }))}${event.time ? ` às ${event.time}` : ""}: ${event.title}. Abrir no calendário.`);

      const dateBox = document.createElement("span");
      dateBox.className = "dashboard-event-date";
      const dayNumber = document.createElement("strong");
      dayNumber.textContent = formatDate(date, { day: "numeric" });
      const month = document.createElement("small");
      month.textContent = formatDate(date, { month: "short" }).replace(".", "");
      dateBox.append(dayNumber, month);

      const details = document.createElement("span");
      details.className = "dashboard-event-details";
      const title = document.createElement("strong");
      title.textContent = event.title;
      const meta = document.createElement("small");
      meta.textContent = event.time || "Dia todo";
      details.append(title, meta);

      const arrow = document.createElement("span");
      arrow.className = "dashboard-event-arrow";
      arrow.setAttribute("aria-hidden", "true");
      arrow.textContent = "→";
      item.append(dateBox, details, arrow);
      eventsContainer.append(item);
    });
    eventsEmpty.hidden = upcoming.length > 0;
  }

  function renderMiniCalendar(events, today) {
    const year = today.getFullYear();
    const month = today.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startOffset = firstOfMonth.getDay();
    const cellCount = Math.ceil((startOffset + daysInMonth) / 7) * 7;
    const todayKey = dateKey(today);
    const eventDates = new Set(events
      .filter((event) => parseDateKey(event.date))
      .map((event) => event.date));

    monthLabel.textContent = capitalize(formatDate(today, { month: "long", year: "numeric" }));
    calendarLink.href = "calendario.html";
    miniCalendar.replaceChildren();
    for (let index = 0; index < cellCount; index += 1) {
      const date = new Date(year, month, index - startOffset + 1);
      const key = dateKey(date);
      const cell = document.createElement("span");
      cell.className = "dashboard-mini-day";
      if (date.getMonth() !== month) {
        cell.classList.add("dashboard-mini-day--outside");
      }
      if (key === todayKey) {
        cell.classList.add("dashboard-mini-day--today");
        cell.setAttribute("aria-current", "date");
      }
      const number = document.createElement("span");
      number.textContent = String(date.getDate());
      cell.append(number);
      if (eventDates.has(key)) {
        const marker = document.createElement("i");
        marker.className = "dashboard-mini-day-marker";
        marker.setAttribute("aria-hidden", "true");
        cell.append(marker);
      }
      miniCalendar.append(cell);
    }
  }

  function renderTodaySchedule(schedules, disciplines, today) {
    const disciplinesById = new Map(disciplines.map((discipline) => [discipline.id, discipline]));
    const todaysClasses = schedules
      .filter((schedule) =>
        schedule &&
        schedule.day === today.getDay() &&
        typeof schedule.start === "string" &&
        typeof schedule.end === "string" &&
        disciplinesById.has(schedule.disciplineId)
      )
      .sort((first, second) => first.start.localeCompare(second.start));

    todayDateLabel.textContent = capitalize(formatDate(today, {
      weekday: "long",
      day: "numeric",
      month: "long"
    }));
    todaySchedule.replaceChildren();
    todaysClasses.forEach((schedule) => {
      const discipline = disciplinesById.get(schedule.disciplineId);
      const item = document.createElement("article");
      item.className = "dashboard-class-item";
      if (typeof discipline.color === "string" && /^#[\da-f]{6}$/i.test(discipline.color)) {
        item.style.setProperty("--dashboard-class-color", discipline.color);
      }
      const time = document.createElement("time");
      time.className = "dashboard-class-time";
      time.textContent = `${schedule.start}–${schedule.end}`;
      const details = document.createElement("span");
      details.className = "dashboard-class-details";
      const name = document.createElement("strong");
      name.textContent = discipline.name;
      details.append(name);
      if (discipline.location) {
        const location = document.createElement("small");
        location.textContent = discipline.location;
        details.append(location);
      }
      item.append(time, details);
      todaySchedule.append(item);
    });
    todayEmpty.hidden = todaysClasses.length > 0;
  }

  function renderNotes(notes, disciplines) {
    const disciplineNames = new Map(disciplines.map((discipline) => [discipline.id, discipline.name]));
    const recentNotes = notes
      .filter((note) => note && typeof note.id === "string" && typeof note.title === "string")
      .sort((first, second) =>
        Date.parse(second.createdAt || second.updatedAt || "") -
        Date.parse(first.createdAt || first.updatedAt || "")
      )
      .slice(0, shelfLimit);

    notesContainer.replaceChildren();
    recentNotes.forEach((note) => {
      const card = document.createElement("a");
      card.className = "dashboard-shelf-card dashboard-note-card";
      card.href = "anotacoes.html";
      const title = document.createElement("strong");
      title.textContent = note.title;
      const excerpt = document.createElement("p");
      const content = typeof note.content === "string" ? note.content.replace(/\s+/g, " ").trim() : "";
      excerpt.textContent = content || "Anotação sem texto";
      const meta = document.createElement("small");
      const discipline = disciplineNames.get(note.disciplineId);
      meta.textContent = [discipline || "Sem disciplina", formatStoredDate(note.createdAt || note.updatedAt)].filter(Boolean).join(" · ");
      card.append(title, excerpt, meta);
      notesContainer.append(card);
    });
    notesEmpty.hidden = recentNotes.length > 0;
  }

  function fileExtension(name) {
    const dot = name.lastIndexOf(".");
    return dot < 0 ? "" : name.slice(dot + 1).toUpperCase();
  }

  function formatFileSize(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) {
      return "";
    }
    return bytes < 1024 * 1024
      ? `${Math.max(1, Math.round(bytes / 1024))} KB`
      : `${(bytes / (1024 * 1024)).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
  }

  function openLibraryDatabase() {
    if (!window.indexedDB) {
      return Promise.reject(new Error("Este navegador não oferece suporte ao armazenamento de materiais."));
    }
    if (!libraryDatabasePromise) {
      libraryDatabasePromise = new Promise((resolve, reject) => {
        const request = window.indexedDB.open(libraryDatabaseName, libraryDatabaseVersion);
        request.onupgradeneeded = () => {
          const database = request.result;
          if (!database.objectStoreNames.contains("materials")) {
            database.createObjectStore("materials", { keyPath: "id" });
          }
        };
        request.onsuccess = () => {
          const database = request.result;
          database.onversionchange = () => database.close();
          resolve(database);
        };
        request.onerror = () => {
          libraryDatabasePromise = null;
          reject(request.error || new Error("Não foi possível abrir os materiais."));
        };
        request.onblocked = () => {
          libraryDatabasePromise = null;
          reject(new Error("O armazenamento está ocupado por outra aba."));
        };
      });
    }
    return libraryDatabasePromise;
  }

  async function getLibraryMaterials() {
    if (window.QueroEstudarApi) {
      const rows = await window.QueroEstudarApi.get("/api/materiais");
      return rows.map((item) => ({
        id: item.id,
        title: item.title,
        name: item.original_name,
        size: Number(item.file_size),
        disciplineId: item.discipline_id,
        addedAt: item.added_at
      }));
    }
    const database = await openLibraryDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction("materials", "readonly");
      const request = transaction.objectStore("materials").getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Não foi possível ler os materiais."));
      transaction.onerror = () => reject(transaction.error || new Error("Falha ao carregar a biblioteca."));
    });
  }

  function renderLibrary(materials) {
    const recentMaterials = materials
      .filter((material) =>
        material &&
        typeof material.id === "string" &&
        typeof material.title === "string" &&
        typeof material.name === "string"
      )
      .sort((first, second) => (second.addedAt || "").localeCompare(first.addedAt || ""))
      .slice(0, shelfLimit);

    libraryContainer.replaceChildren();
    recentMaterials.forEach((material) => {
      const card = document.createElement("a");
      card.className = "dashboard-shelf-card dashboard-library-card";
      card.href = `biblioteca.html?material=${encodeURIComponent(material.id)}`;
      const badge = document.createElement("span");
      badge.className = `dashboard-file-badge dashboard-file-badge--${fileExtension(material.name).toLowerCase()}`;
      badge.textContent = fileExtension(material.name) || "ARQ";
      const title = document.createElement("strong");
      title.textContent = material.title;
      const fileName = document.createElement("small");
      fileName.textContent = material.name;
      const meta = document.createElement("small");
      meta.textContent = [formatFileSize(material.size), formatStoredDate(material.addedAt)].filter(Boolean).join(" · ");
      card.append(badge, title, fileName, meta);
      libraryContainer.append(card);
    });
    libraryEmpty.hidden = recentMaterials.length > 0;
  }

  async function refreshDashboard() {
    warnings = [];
    const now = new Date();
    let academic = null;
    if (window.QueroEstudarApi) {
      try {
        academic = await window.QueroEstudarApi.academic();
      } catch (error) {
        console.error("Erro ao carregar dados acadêmicos:", error);
        warnings.push("Não foi possível carregar dados acadêmicos.");
      }
    }
    const events = (academic ? academic.eventos : readStoredArray(eventStorageKey, "eventos do calendário"))
      .filter((event) =>
        event &&
        typeof event.title === "string" &&
        typeof event.date === "string"
      );
    const schedules = academic ? academic.horarios : readStoredArray(scheduleStorageKey, "horários de aula");
    const disciplines = academic ? academic.disciplinas : readStoredArray(disciplineStorageKey, "disciplinas")
      .filter((discipline) =>
        discipline &&
        typeof discipline.id === "string" &&
        typeof discipline.name === "string"
      );
    const notes = academic ? academic.anotacoes : readStoredArray(notesStorageKey, "anotações");

    const hour = now.getHours();
    greeting.textContent = hour < 12 ? "Bom dia!" : hour < 18 ? "Boa tarde!" : "Boa noite!";
    dateLabel.textContent = capitalize(formatDate(now, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    }));

    renderEvents(events, now);
    renderMiniCalendar(events, now);
    renderTodaySchedule(schedules, disciplines, now);
    renderNotes(notes, disciplines);

    try {
      renderLibrary(await getLibraryMaterials());
    } catch (error) {
      console.error("Erro ao carregar materiais recentes:", error);
      warnings.push("Não foi possível carregar os materiais da biblioteca.");
      libraryContainer.replaceChildren();
      libraryEmpty.hidden = false;
    }
    setStatus(warnings.join(" "));
  }

  const refreshKeys = new Set([
    eventStorageKey,
    scheduleStorageKey,
    disciplineStorageKey,
    notesStorageKey,
    libraryNotificationsKey
  ]);
  window.addEventListener("storage", (event) => {
    if (!event.key || refreshKeys.has(event.key)) {
      refreshDashboard();
    }
  });
  window.addEventListener("focus", refreshDashboard);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      refreshDashboard();
    }
  });

  refreshDashboard();
})();
