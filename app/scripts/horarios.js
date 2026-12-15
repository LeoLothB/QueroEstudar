(() => {
  const disciplineStorageKey = "queroestudar.disciplines";
  const scheduleStorageKey = "queroestudar.class-schedules";
  const visibleDaysStorageKey = "queroestudar.schedule-visible-days";
  const defaultDisciplineColor = "#e8a45b";
  const days = [
    { value: 0, name: "Domingo" },
    { value: 1, name: "Segunda" },
    { value: 2, name: "Terça" },
    { value: 3, name: "Quarta" },
    { value: 4, name: "Quinta" },
    { value: 5, name: "Sexta" },
    { value: 6, name: "Sábado" }
  ];

  const grid = document.querySelector("#schedule-grid");
  const scheduleStatus = document.querySelector("#schedule-status");
  const clearSchedulesButton = document.querySelector("#clear-schedules");
  const noVisibleDaysMessage = document.querySelector("#schedule-no-visible-days");
  const dayFilterContainer = document.querySelector("#schedule-day-filter");
  const dayFilterTrigger = document.querySelector("#schedule-day-filter-trigger");
  const dayFilterMenu = document.querySelector("#schedule-day-filter-menu");
  const dayFilterInputs = Array.from(document.querySelectorAll("[data-schedule-day]"));
  const showAllScheduleDaysButton = document.querySelector("#show-all-schedule-days");
  const showWeekdaysScheduleDaysButton = document.querySelector("#show-weekdays-schedule-days");
  const showDaysWithSchedulesButton = document.querySelector("#show-days-with-schedules");
  const weeklyDurationSummary = document.querySelector("#schedule-weekly-duration");
  const weeklyCountSummary = document.querySelector("#schedule-weekly-count");
  const scheduleDialog = document.querySelector("#schedule-dialog");
  const scheduleDialogTitle = document.querySelector("#schedule-dialog-title");
  const scheduleDetailsScreen = document.querySelector("#schedule-details-screen");
  const scheduleDetailsSubject = document.querySelector("#schedule-details-subject");
  const scheduleDetailName = document.querySelector("#schedule-detail-name");
  const scheduleDetailDay = document.querySelector("#schedule-detail-day");
  const scheduleDetailTime = document.querySelector("#schedule-detail-time");
  const scheduleDetailLocation = document.querySelector("#schedule-detail-location");
  const scheduleDetailProfessor = document.querySelector("#schedule-detail-professor");
  const editScheduleDetailsButton = document.querySelector("#edit-schedule-details");
  const scheduleForm = document.querySelector("#schedule-form");
  const disciplineSelect = document.querySelector("#schedule-discipline");
  const disciplinePicker = document.querySelector("#schedule-discipline-picker");
  const disciplinePickerTrigger = document.querySelector("#schedule-discipline-trigger");
  const disciplinePickerLabel = document.querySelector("#schedule-discipline-label");
  const disciplinePickerHint = document.querySelector("#schedule-discipline-hint");
  const disciplinePickerOptions = document.querySelector("#schedule-discipline-options");
  const dayInputs = Array.from(document.querySelectorAll('input[name="day"]'));
  const startInput = document.querySelector("#schedule-start");
  const endInput = document.querySelector("#schedule-end");
  const scheduleFeedback = document.querySelector("#schedule-form-feedback");
  const deleteScheduleButton = document.querySelector("#delete-schedule");

  const disciplineDialog = document.querySelector("#discipline-dialog");
  const disciplineListScreen = document.querySelector("#discipline-list-screen");
  const disciplineFormScreen = document.querySelector("#discipline-form-screen");
  const disciplineConfirmationScreen = document.querySelector("#discipline-confirmation-screen");
  const disciplineConfirmationMessage = document.querySelector("#discipline-confirmation-message");
  const disciplineForm = document.querySelector("#discipline-form");
  const disciplineFormHeading = document.querySelector("#discipline-form-heading");
  const disciplineNameInput = document.querySelector("#discipline-name");
  const disciplineProfessorInput = document.querySelector("#discipline-professor");
  const disciplineLocationInput = document.querySelector("#discipline-location");
  const disciplineColorInput = document.querySelector("#discipline-color");
  const disciplineColorPresets = Array.from(document.querySelectorAll("[data-discipline-color]"));
  const disciplineFeedback = document.querySelector("#discipline-form-feedback");
  const disciplineList = document.querySelector("#discipline-list");
  const deleteDisciplineButton = document.querySelector("#delete-discipline");
  const confirmationDialog = document.querySelector("#confirmation-dialog");
  const confirmationMessage = document.querySelector("#confirmation-message");
  const confirmationDeleteButton = document.querySelector("#confirmation-delete");
  let confirmationAction = null;

  let disciplines = loadDisciplines();
  let schedules = loadSchedules();
  let visibleDays = loadVisibleDays();
  let editingScheduleId = null;
  let editingDisciplineId = null;
  let disciplineConfirmationAction = null;
  let disciplineConfirmationReturnScreen = "list";

  async function hydrateAcademicSchedules() {
    if (!window.QueroEstudarApi) return;
    try {
      const data = await window.QueroEstudarApi.academic();
      disciplines = (data.disciplinas || []).map((item) => ({
        id: item.id,
        name: item.name,
        professor: item.professor || "",
        location: item.location || "",
        color: normalizeDisciplineColor(item.color)
      }));
      schedules = (data.horarios || []).map((item) => ({
        id: item.id,
        disciplineId: item.disciplineId,
        day: Number(item.day),
        start: String(item.start).slice(0, 5),
        end: String(item.end).slice(0, 5)
      }));
      renderDisciplines();
      updateDisciplineSelect();
      renderSchedule();
    } catch (error) {
      scheduleStatus.hidden = false;
      scheduleStatus.textContent = "Não foi possível carregar os horários do servidor.";
      console.error(error);
    }
  }

  function createId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function escapeHtml(value) {
    const element = document.createElement("div");
    element.textContent = value;
    return element.innerHTML;
  }

  function normalizeDisciplineColor(color) {
    return typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color)
      ? color.toLowerCase()
      : defaultDisciplineColor;
  }

  function getColorRgb(color) {
    const hex = normalizeDisciplineColor(color).slice(1);
    return [0, 2, 4].map((index) => parseInt(hex.slice(index, index + 2), 16)).join(", ");
  }

  function syncDisciplineColorPresets() {
    const selectedColor = normalizeDisciplineColor(disciplineColorInput.value);
    disciplineColorPresets.forEach((preset) => {
      preset.setAttribute("aria-pressed", String(preset.dataset.disciplineColor === selectedColor));
    });
  }

  function loadDisciplines() {
    try {
      const saved = JSON.parse(localStorage.getItem(disciplineStorageKey) || "[]");
      if (!Array.isArray(saved)) {
        throw new Error("Formato inválido.");
      }
      return saved.filter((item) =>
        item &&
        typeof item.id === "string" &&
        typeof item.name === "string" &&
        typeof item.location === "string"
      ).map((item) => ({
        ...item,
        color: normalizeDisciplineColor(item.color)
      }));
    } catch (error) {
      scheduleStatus.hidden = false;
      scheduleStatus.textContent = "Não foi possível carregar as disciplinas.";
      console.error("Erro ao carregar disciplinas:", error);
      return [];
    }
  }

  function loadSchedules() {
    try {
      const saved = JSON.parse(localStorage.getItem(scheduleStorageKey) || "[]");
      if (!Array.isArray(saved)) {
        throw new Error("Formato inválido.");
      }
      const validSchedules = saved.filter((item) =>
        item &&
        typeof item.id === "string" &&
        typeof item.disciplineId === "string" &&
        Number.isInteger(item.day) &&
        typeof item.start === "string" &&
        typeof item.end === "string"
      );
      return migrateLegacySchedules(saved, validSchedules);
    } catch (error) {
      scheduleStatus.hidden = false;
      scheduleStatus.textContent = "Não foi possível carregar os horários.";
      console.error("Erro ao carregar horários:", error);
      return [];
    }
  }

  function loadVisibleDays() {
    try {
      const saved = localStorage.getItem(visibleDaysStorageKey);
      if (saved === null) {
        return new Set(days.map((day) => day.value));
      }
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) {
        throw new Error("Formato inválido.");
      }
      return new Set(parsed.filter((value) =>
        Number.isInteger(value) && days.some((day) => day.value === value)
      ));
    } catch (error) {
      scheduleStatus.hidden = false;
      scheduleStatus.textContent = "Não foi possível carregar as preferências dos dias.";
      console.error("Erro ao carregar os dias visíveis:", error);
      return new Set(days.map((day) => day.value));
    }
  }

  function saveVisibleDays() {
    if (window.QueroEstudarApi) {
      window.QueroEstudarApi.put("/api/preferencias", {
        visibleWeekDays: [...visibleDays],
        sidebarCollapsed: false,
        rememberLastView: true
      }).catch((error) => {
        scheduleStatus.hidden = false;
        scheduleStatus.textContent = "Não foi possível salvar os dias visíveis no servidor.";
        console.error(error);
      });
      return true;
    }
    return false;
  }

  function migrateLegacySchedules(saved, validSchedules) {
    if (validSchedules.length === saved.length) {
      return validSchedules;
    }
    const migratedSchedules = [];
    saved.forEach((item) => {
      if (
        item &&
        typeof item.id === "string" &&
        typeof item.subject === "string" &&
        typeof item.location === "string" &&
        Number.isInteger(item.day)
      ) {
        let discipline = disciplines.find((entry) =>
          entry.name === item.subject && entry.location === item.location
        );
        if (!discipline) {
          discipline = {
            id: createId(),
            name: item.subject,
            professor: typeof item.professor === "string" ? item.professor : "",
            location: item.location,
            color: defaultDisciplineColor
          };
          disciplines.push(discipline);
        }
        migratedSchedules.push({
          id: item.id,
          disciplineId: discipline.id,
          day: item.day,
          start: item.start,
          end: item.end
        });
      }
    });
    saveDisciplines();
    saveSchedules(migratedSchedules);
    return migratedSchedules;
  }

  function saveDisciplines() {
    try {
      localStorage.setItem(disciplineStorageKey, JSON.stringify(disciplines));
      window.dispatchEvent(new Event("schedule-reminders-changed"));
      return true;
    } catch (error) {
      console.error("Erro ao salvar disciplinas:", error);
      return false;
    }
  }

  function saveSchedules(nextSchedules = schedules) {
    schedules = nextSchedules;
    if (window.QueroEstudarApi) {
      window.QueroEstudarApi.syncAcademic({ disciplinas: disciplines, horarios: schedules })
        .then(() => {
          scheduleStatus.hidden = true;
          scheduleStatus.textContent = "";
          window.dispatchEvent(new Event("schedule-reminders-changed"));
        })
        .catch((error) => {
          scheduleStatus.hidden = false;
          scheduleStatus.textContent = "Não foi possível salvar os horários no servidor.";
          console.error(error);
        });
      return true;
    }
    return false;
  }

  function findDiscipline(id) {
    return disciplines.find((discipline) => discipline.id === id);
  }

  function sortSchedules(items) {
    return [...items].sort((a, b) =>
      a.start.localeCompare(b.start) ||
      (findDiscipline(a.disciplineId)?.name || "").localeCompare(
        findDiscipline(b.disciplineId)?.name || "",
        "pt-BR"
      )
    );
  }

  function timeToMinutes(time) {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  }

  function formatDuration(minutes) {
    if (minutes === 0) {
      return "0 h";
    }
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    if (hours === 0) {
      return `${remainingMinutes} min`;
    }
    return remainingMinutes === 0
      ? `${hours} h`
      : `${hours} h ${remainingMinutes} min`;
  }

  function renderWeeklySummary() {
    const totalMinutes = schedules.reduce(
      (total, item) => total + timeToMinutes(item.end) - timeToMinutes(item.start),
      0
    );
    weeklyDurationSummary.textContent = formatDuration(totalMinutes);
    weeklyCountSummary.textContent = String(schedules.length);
  }

  function updateCurrentTimeMarker() {
    const now = new Date();
    const today = now.getDay();
    grid.querySelectorAll(".schedule-day-header").forEach((header) => {
      header.classList.toggle("schedule-day-header--today", Number(header.dataset.dayValue) === today);
    });
    grid.querySelectorAll(".schedule-current-time-marker").forEach((marker) => marker.remove());

    const currentDayList = grid.querySelector(`.schedule-day-list[data-day-value="${today}"]`);
    if (!currentDayList) {
      return;
    }
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const timelineStart = Number(grid.dataset.timelineStart);
    const timelineEnd = Number(grid.dataset.timelineEnd);
    if (currentMinutes < timelineStart || currentMinutes >= timelineEnd) {
      return;
    }

    const marker = document.createElement("div");
    marker.className = "schedule-current-time-marker";
    marker.setAttribute("aria-hidden", "true");
    marker.style.top = `${currentMinutes - timelineStart}px`;
    currentDayList.appendChild(marker);
  }

  function syncDayFilterControls() {
    dayFilterInputs.forEach((input) => {
      input.checked = visibleDays.has(Number(input.dataset.scheduleDay));
    });
    dayFilterTrigger.setAttribute(
      "aria-label",
      visibleDays.size === days.length
        ? "Filtrar dias da semana"
        : `Dias visíveis: ${visibleDays.size} de ${days.length}`
    );
    dayFilterTrigger.classList.toggle("schedule-day-filter-trigger--active", visibleDays.size !== days.length);
  }

  function setVisibleDays(nextDays) {
    const previousDays = visibleDays;
    visibleDays = new Set(nextDays);
    if (!saveVisibleDays()) {
      visibleDays = previousDays;
    }
    syncDayFilterControls();
    renderSchedule();
  }

  function setDayFilterMenuOpen(open) {
    dayFilterMenu.hidden = !open;
    dayFilterTrigger.setAttribute("aria-expanded", String(open));
  }

  function renderDisciplines() {
    disciplineList.replaceChildren();
    if (disciplines.length === 0) {
      const empty = document.createElement("p");
      empty.className = "discipline-card-details";
      empty.textContent = "Nenhuma disciplina cadastrada.";
      disciplineList.appendChild(empty);
      return;
    }

    disciplines.forEach((discipline) => {
      const card = document.createElement("div");
      card.className = "discipline-card";
      card.dataset.disciplineId = discipline.id;
      const details = [
        discipline.location,
        discipline.professor || "Professor não informado"
      ].join(" · ");
      card.style.setProperty("--discipline-color", normalizeDisciplineColor(discipline.color));
      card.style.setProperty("--discipline-color-rgb", getColorRgb(discipline.color));
      card.innerHTML =
        `<span><span class="discipline-card-name-row"><span class="discipline-card-color" aria-hidden="true"></span>` +
        `<span class="discipline-card-name">${escapeHtml(discipline.name)}</span></span>` +
        `<span class="discipline-card-details">${escapeHtml(details)}</span></span>` +
        `<span class="discipline-card-actions">` +
        `<button class="discipline-action-button discipline-action-edit" type="button" data-action="edit" aria-label="Editar ${escapeHtml(discipline.name)}" title="Editar">` +
        `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M13.5 6.5 17.5 10.5M4 20l4.5-1 10-10a2.12 2.12 0 0 0-3-3l-10 10L4 20Z" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>` +
        `</button>` +
        `<button class="discipline-action-button discipline-action-button--delete" type="button" data-action="delete" aria-label="Excluir ${escapeHtml(discipline.name)}" title="Excluir">` +
        `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>` +
        `</button></span>`;
      disciplineList.appendChild(card);
    });
  }

  function updateDisciplineSelect() {
    const selectedId = disciplineSelect.value;
    disciplinePickerOptions.replaceChildren();
    disciplines
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
      .forEach((discipline) => {
        const option = document.createElement("button");
        option.type = "button";
        option.className = "schedule-discipline-option";
        option.id = `discipline-option-${discipline.id}`;
        option.dataset.disciplineId = discipline.id;
        option.style.setProperty("--discipline-color", normalizeDisciplineColor(discipline.color));
        option.style.setProperty("--discipline-color-rgb", getColorRgb(discipline.color));
        option.setAttribute("role", "option");
        option.setAttribute("aria-selected", String(discipline.id === selectedId));
        option.innerHTML =
          `<span class="schedule-discipline-option-mark">${escapeHtml(discipline.name.slice(0, 1).toLocaleUpperCase("pt-BR"))}</span>` +
          `<span class="schedule-discipline-option-copy">` +
          `<span class="schedule-discipline-option-name">${escapeHtml(discipline.name)}</span>` +
          `<span class="schedule-discipline-option-details">${escapeHtml(discipline.location)}` +
          (discipline.professor ? ` · ${escapeHtml(discipline.professor)}` : "") +
          `</span></span>` +
          `<svg class="schedule-discipline-option-check" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m5 12 4 4L19 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
        disciplinePickerOptions.appendChild(option);
      });
    if (disciplines.length === 0) {
      const empty = document.createElement("p");
      empty.className = "schedule-discipline-empty";
      empty.textContent = "Nenhuma disciplina cadastrada.";
      disciplinePickerOptions.appendChild(empty);
    }
    setDisciplinePickerValue(selectedId);
    setDisciplinePickerOpen(false);
  }

  function setDisciplinePickerValue(id) {
    const discipline = findDiscipline(id);
    disciplineSelect.value = discipline ? discipline.id : "";
    disciplinePickerLabel.textContent = discipline ? discipline.name : "Selecione uma disciplina";
    disciplinePickerHint.textContent = discipline
      ? [discipline.location, discipline.professor].filter(Boolean).join(" · ")
      : "Escolha uma matéria para este horário";
    disciplinePickerOptions.querySelectorAll("[role='option']").forEach((option) => {
      option.setAttribute("aria-selected", String(option.dataset.disciplineId === disciplineSelect.value));
    });
  }

  function setDisciplinePickerOpen(open) {
    disciplinePickerOptions.hidden = !open;
    disciplinePickerTrigger.setAttribute("aria-expanded", String(open));
  }

  function toggleDisciplinePicker() {
    const shouldOpen = disciplinePickerOptions.hidden;
    setDisciplinePickerOpen(shouldOpen);
    if (shouldOpen) {
      const selectedOption = disciplinePickerOptions.querySelector("[aria-selected='true']");
      const firstOption = disciplinePickerOptions.querySelector("[role='option']");
      (selectedOption || firstOption)?.focus();
    }
  }

  function renderSchedule() {
    schedules = schedules.filter((item) => findDiscipline(item.disciplineId));
    clearSchedulesButton.disabled = schedules.length === 0;
    showDaysWithSchedulesButton.disabled = schedules.length === 0;
    renderWeeklySummary();
    const visibleDayEntries = days.filter((day) => visibleDays.has(day.value));
    grid.hidden = visibleDayEntries.length === 0;
    noVisibleDaysMessage.hidden = visibleDayEntries.length > 0;
    grid.replaceChildren();
    if (visibleDayEntries.length === 0) {
      return;
    }
    const timeColumnWidth = 44;
    grid.style.gridTemplateColumns = `${timeColumnWidth}px repeat(${visibleDayEntries.length}, minmax(145px, 1fr))`;
    grid.style.minWidth = `${timeColumnWidth + (visibleDayEntries.length * 145)}px`;

    let startHour = 8;
    let endHour = 15;
    if (schedules.length > 0) {
      startHour = Math.floor(Math.min(...schedules.map((item) => timeToMinutes(item.start))) / 60);
      endHour = Math.max(
        startHour + 1,
        Math.ceil(Math.max(...schedules.map((item) => timeToMinutes(item.end))) / 60)
      );
    }
    const timelineHeight = (endHour - startHour) * 60;
    const timelineStart = startHour * 60;
    grid.dataset.timelineStart = String(timelineStart);
    grid.dataset.timelineEnd = String(endHour * 60);
    grid.style.setProperty("--schedule-timeline-height", `${timelineHeight}px`);
    const daySchedulesByValue = new Map(visibleDayEntries.map((day) => [
      day.value,
      sortSchedules(schedules.filter((item) => item.day === day.value))
    ]));

    const timeCorner = document.createElement("div");
    timeCorner.className = "schedule-time-corner";
    timeCorner.textContent = "Hora";
    grid.appendChild(timeCorner);

    visibleDayEntries.forEach((day) => {
      const header = document.createElement("div");
      header.className = "schedule-day-header";
      header.dataset.dayValue = String(day.value);
      const name = document.createElement("span");
      name.className = "schedule-day-name";
      name.textContent = day.name;
      const daySchedules = daySchedulesByValue.get(day.value);
      const dayMinutes = daySchedules.reduce(
        (total, item) => total + timeToMinutes(item.end) - timeToMinutes(item.start),
        0
      );
      const workload = document.createElement("span");
      workload.className = "schedule-day-workload";
      workload.textContent = daySchedules.length > 0
        ? `${daySchedules.length} ${daySchedules.length === 1 ? "aula" : "aulas"} · ${formatDuration(dayMinutes)}`
        : "Sem aulas";
      header.append(name, workload);
      grid.appendChild(header);
    });

    const timeAxis = document.createElement("div");
    timeAxis.className = "schedule-time-axis";
    timeAxis.setAttribute("aria-hidden", "true");
    for (let hour = startHour; hour < endHour; hour += 1) {
      const label = document.createElement("span");
      label.className = "schedule-time-label";
      label.textContent = `${String(hour).padStart(2, "0")}:00`;
      label.style.top = `${(hour - startHour) * 60 + 3}px`;
      timeAxis.appendChild(label);
    }
    grid.appendChild(timeAxis);

    visibleDayEntries.forEach((day) => {
      const list = document.createElement("div");
      list.className = "schedule-day-list";
      list.setAttribute("role", "group");
      list.setAttribute("aria-label", day.name);
      list.dataset.dayValue = String(day.value);
      list.style.height = `${timelineHeight}px`;
      const daySchedules = daySchedulesByValue.get(day.value);

      if (daySchedules.length > 0) {
        daySchedules.forEach((item) => {
          const discipline = findDiscipline(item.disciplineId);
          const card = document.createElement("button");
          card.type = "button";
          card.className = "schedule-class";
          const startMinutes = timeToMinutes(item.start);
          const duration = timeToMinutes(item.end) - startMinutes;
          card.style.top = `${startMinutes - timelineStart}px`;
          card.style.height = `${duration}px`;
          card.style.setProperty("--schedule-color", normalizeDisciplineColor(discipline.color));
          card.style.setProperty("--schedule-color-rgb", getColorRgb(discipline.color));
          card.dataset.scheduleId = item.id;
          card.setAttribute("aria-label", `Ver detalhes de ${discipline.name}, ${day.name}, ${item.start} - ${item.end}`);
          card.title = `${discipline.name} · ${item.start} - ${item.end} · ${discipline.location}` +
            (discipline.professor ? ` · ${discipline.professor}` : "");
          if (duration < 24) {
            card.classList.add("schedule-class--time-only");
          } else if (duration < 45) {
            card.classList.add("schedule-class--very-compact");
          } else if (duration < 60) {
            card.classList.add("schedule-class--compact");
          }
          card.innerHTML =
            `<span class="schedule-class-time">${escapeHtml(item.start)} - ${escapeHtml(item.end)}</span>` +
            `<span class="schedule-class-name">${escapeHtml(discipline.name)}</span>` +
            `<span class="schedule-class-location">${escapeHtml(discipline.location)}</span>` +
            (discipline.professor ? `<span class="schedule-class-professor">${escapeHtml(discipline.professor)}</span>` : "");
          list.appendChild(card);
        });
      }
      grid.appendChild(list);
    });
    updateCurrentTimeMarker();
  }

  function showFeedback(element, message) {
    element.textContent = message;
    element.hidden = false;
  }

  function clearFeedback(element) {
    element.textContent = "";
    element.hidden = true;
  }

  function openScheduleCreate() {
    editingScheduleId = null;
    scheduleDialogTitle.textContent = "Novo horário";
    showScheduleDialogScreen("form");
    scheduleForm.reset();
    deleteScheduleButton.hidden = true;
    clearFeedback(scheduleFeedback);
    updateDisciplineSelect();
    if (disciplines.length === 0) {
      showFeedback(scheduleFeedback, "Cadastre uma disciplina antes de criar um horário.");
    }
    scheduleDialog.showModal();
  }

  function showScheduleDialogScreen(screen) {
    const showDetails = screen === "details";
    scheduleDetailsScreen.hidden = !showDetails;
    scheduleForm.hidden = showDetails;
    editScheduleDetailsButton.hidden = !showDetails;
  }

  function openScheduleDetails(id) {
    const schedule = schedules.find((item) => item.id === id);
    const discipline = schedule && findDiscipline(schedule.disciplineId);
    if (!schedule || !discipline) {
      return;
    }

    editingScheduleId = id;
    scheduleDialogTitle.textContent = "Detalhes do horário";
    scheduleDetailName.textContent = discipline.name;
    scheduleDetailDay.textContent = days.find((day) => day.value === schedule.day)?.name || "—";
    scheduleDetailTime.textContent = `${schedule.start} - ${schedule.end}`;
    scheduleDetailLocation.textContent = discipline.location || "Não informado";
    scheduleDetailProfessor.textContent = discipline.professor || "Não informado";
    scheduleDetailsSubject.style.setProperty("--schedule-color", normalizeDisciplineColor(discipline.color));
    scheduleDetailsSubject.style.setProperty("--schedule-color-rgb", getColorRgb(discipline.color));
    showScheduleDialogScreen("details");
    if (!scheduleDialog.open) {
      scheduleDialog.showModal();
    }
  }

  function openScheduleEdit(id) {
    const schedule = schedules.find((item) => item.id === id);
    if (!schedule) {
      return;
    }
    editingScheduleId = id;
    scheduleDialogTitle.textContent = "Editar horário";
    showScheduleDialogScreen("form");
    updateDisciplineSelect();
    setDisciplinePickerValue(schedule.disciplineId);
    dayInputs.forEach((input) => {
      input.checked = Number(input.value) === schedule.day;
    });
    startInput.value = schedule.start;
    endInput.value = schedule.end;
    deleteScheduleButton.hidden = false;
    clearFeedback(scheduleFeedback);
    if (!scheduleDialog.open) {
      scheduleDialog.showModal();
    }
  }

  function closeScheduleDialog() {
    if (scheduleDialog.open) {
      scheduleDialog.close();
    }
  }

  function hasConflict(candidate) {
    return schedules.some((item) =>
      item.id !== editingScheduleId &&
      item.day === candidate.day &&
      candidate.start < item.end &&
      candidate.end > item.start
    );
  }

  scheduleForm.addEventListener("submit", (event) => {
    event.preventDefault();
    clearFeedback(scheduleFeedback);
    if (!scheduleForm.checkValidity()) {
      scheduleForm.reportValidity();
      return;
    }
    const selectedDay = dayInputs.find((input) => input.checked);
    if (!selectedDay) {
      showFeedback(scheduleFeedback, "Selecione o dia da semana.");
      return;
    }
    const candidate = {
      id: editingScheduleId || createId(),
      disciplineId: disciplineSelect.value,
      day: Number(selectedDay.value),
      start: startInput.value,
      end: endInput.value
    };
    if (!candidate.disciplineId || !findDiscipline(candidate.disciplineId)) {
      showFeedback(scheduleFeedback, "Selecione uma disciplina.");
      return;
    }
    if (candidate.start >= candidate.end) {
      showFeedback(scheduleFeedback, "O horário de término deve ser posterior ao horário de início.");
      return;
    }
    if (hasConflict(candidate)) {
      showFeedback(scheduleFeedback, "Conflito de horário detectado");
      return;
    }
    if (editingScheduleId) {
      schedules = schedules.map((item) => item.id === editingScheduleId ? candidate : item);
    } else {
      schedules.push(candidate);
    }
    if (!saveSchedules()) {
      showFeedback(scheduleFeedback, "Não foi possível salvar o horário.");
      return;
    }
    renderSchedule();
    closeScheduleDialog();
  });

  function openDisciplineDialog() {
    editingDisciplineId = null;
    disciplineFormHeading.textContent = "Nova disciplina";
    disciplineForm.reset();
    syncDisciplineColorPresets();
    deleteDisciplineButton.hidden = true;
    clearFeedback(disciplineFeedback);
    showDisciplineScreen("list");
    disciplineDialog.showModal();
  }

  function openDisciplineCreate() {
    editingDisciplineId = null;
    disciplineFormHeading.textContent = "Nova disciplina";
    disciplineForm.reset();
    syncDisciplineColorPresets();
    deleteDisciplineButton.hidden = true;
    clearFeedback(disciplineFeedback);
    showDisciplineScreen("form");
  }

  function openDisciplineEdit(id) {
    const discipline = findDiscipline(id);
    if (!discipline) {
      return;
    }
    editingDisciplineId = id;
    disciplineFormHeading.textContent = "Editar disciplina";
    disciplineNameInput.value = discipline.name;
    disciplineProfessorInput.value = discipline.professor || "";
    disciplineLocationInput.value = discipline.location;
    disciplineColorInput.value = normalizeDisciplineColor(discipline.color);
    syncDisciplineColorPresets();
    deleteDisciplineButton.hidden = false;
    clearFeedback(disciplineFeedback);
    showDisciplineScreen("form");
  }

  function closeDisciplineDialog() {
    if (disciplineDialog.open) {
      disciplineDialog.close();
    }
  }

  function showDisciplineScreen(screen) {
    disciplineListScreen.hidden = screen !== "list";
    disciplineFormScreen.hidden = screen !== "form";
    disciplineConfirmationScreen.hidden = screen !== "confirmation";
  }

  function returnToDisciplineList() {
    disciplineForm.reset();
    syncDisciplineColorPresets();
    editingDisciplineId = null;
    disciplineFormHeading.textContent = "Nova disciplina";
    deleteDisciplineButton.hidden = true;
    clearFeedback(disciplineFeedback);
    showDisciplineScreen("list");
  }

  function openDisciplineDeleteConfirmation(message, returnScreen, action) {
    disciplineConfirmationMessage.textContent = message;
    disciplineConfirmationAction = action;
    disciplineConfirmationReturnScreen = returnScreen;
    showDisciplineScreen("confirmation");
  }

  function openConfirmation(message, action, confirmLabel = "Excluir") {
    confirmationMessage.textContent = message;
    confirmationAction = action;
    confirmationDeleteButton.textContent = confirmLabel;
    confirmationDialog.showModal();
  }

  function closeConfirmation() {
    confirmationAction = null;
    if (confirmationDialog.open) {
      confirmationDialog.close();
    }
  }

  disciplineForm.addEventListener("submit", (event) => {
    event.preventDefault();
    clearFeedback(disciplineFeedback);
    if (!disciplineForm.checkValidity()) {
      disciplineForm.reportValidity();
      return;
    }
    const candidate = {
      id: editingDisciplineId || createId(),
      name: disciplineNameInput.value.trim(),
      professor: disciplineProfessorInput.value.trim(),
      location: disciplineLocationInput.value.trim(),
      color: normalizeDisciplineColor(disciplineColorInput.value)
    };
    if (!candidate.name || !candidate.location) {
      showFeedback(disciplineFeedback, "Preencha todos os campos obrigatórios.");
      return;
    }
    if (editingDisciplineId) {
      disciplines = disciplines.map((item) => item.id === editingDisciplineId ? candidate : item);
    } else {
      disciplines.push(candidate);
    }
    if (!saveDisciplines()) {
      showFeedback(disciplineFeedback, "Não foi possível salvar a disciplina.");
      return;
    }
    renderDisciplines();
    updateDisciplineSelect();
    renderSchedule();
    disciplineForm.reset();
    editingDisciplineId = null;
    disciplineFormHeading.textContent = "Nova disciplina";
    deleteDisciplineButton.hidden = true;
    showDisciplineScreen("list");
  });

  disciplineList.addEventListener("click", (event) => {
    const actionButton = event.target.closest("[data-action]");
    if (!actionButton) {
      return;
    }
    const card = actionButton.closest("[data-discipline-id]");
    if (!card) {
      return;
    }
    if (actionButton.dataset.action === "edit") {
      openDisciplineEdit(card.dataset.disciplineId);
      return;
    }
    deleteDisciplineById(card.dataset.disciplineId);
  });

  disciplinePickerTrigger.addEventListener("click", toggleDisciplinePicker);
  disciplineColorPresets.forEach((preset) => {
    preset.addEventListener("click", () => {
      disciplineColorInput.value = preset.dataset.disciplineColor;
      syncDisciplineColorPresets();
    });
  });
  disciplineColorInput.addEventListener("input", syncDisciplineColorPresets);
  disciplineColorInput.addEventListener("change", syncDisciplineColorPresets);
  disciplinePickerTrigger.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (disciplinePickerOptions.hidden) {
        setDisciplinePickerOpen(true);
      }
      const selectedOption = disciplinePickerOptions.querySelector("[aria-selected='true']");
      const firstOption = disciplinePickerOptions.querySelector("[role='option']");
      (selectedOption || firstOption)?.focus();
    }
  });
  disciplinePickerOptions.addEventListener("click", (event) => {
    const option = event.target.closest("[role='option'][data-discipline-id]");
    if (!option) {
      return;
    }
    setDisciplinePickerValue(option.dataset.disciplineId);
    setDisciplinePickerOpen(false);
    disciplinePickerTrigger.focus();
  });
  disciplinePickerOptions.addEventListener("keydown", (event) => {
    const options = Array.from(disciplinePickerOptions.querySelectorAll("[role='option']"));
    const currentIndex = options.indexOf(event.target.closest("[role='option']"));
    let nextIndex = currentIndex;

    if (event.key === "ArrowDown") {
      nextIndex = Math.min(currentIndex + 1, options.length - 1);
    } else if (event.key === "ArrowUp") {
      nextIndex = Math.max(currentIndex - 1, 0);
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = options.length - 1;
    } else if (event.key === "Escape") {
      event.preventDefault();
      setDisciplinePickerOpen(false);
      disciplinePickerTrigger.focus();
      return;
    } else {
      return;
    }

    event.preventDefault();
    options[nextIndex]?.focus();
  });
  document.addEventListener("click", (event) => {
    if (!disciplinePicker.contains(event.target)) {
      setDisciplinePickerOpen(false);
    }
  });

  function deleteDisciplineById(id) {
    const discipline = findDiscipline(id);
    if (!discipline) {
      return;
    }
    openDisciplineDeleteConfirmation(
      `Tem certeza que deseja excluir a disciplina "${discipline.name}"? Todos os horários dela serão removidos.`,
      "list",
      () => {
        disciplines = disciplines.filter((item) => item.id !== id);
        schedules = schedules.filter((item) => item.disciplineId !== id);
        if (!saveDisciplines() || !saveSchedules()) {
          scheduleStatus.hidden = false;
          scheduleStatus.textContent = "Não foi possível concluir a exclusão.";
          return;
        }
        returnToDisciplineList();
        clearFeedback(disciplineFeedback);
        renderDisciplines();
        updateDisciplineSelect();
        renderSchedule();
      }
    );
  }

  deleteDisciplineButton.addEventListener("click", () => {
    if (!editingDisciplineId) {
      return;
    }
    const discipline = findDiscipline(editingDisciplineId);
    if (!discipline) {
      return;
    }
    openDisciplineDeleteConfirmation(
      `Tem certeza que deseja excluir a disciplina "${discipline.name}"? Todos os horários dela serão removidos.`,
      "form",
      () => {
        disciplines = disciplines.filter((item) => item.id !== editingDisciplineId);
        schedules = schedules.filter((item) => item.disciplineId !== editingDisciplineId);
        if (!saveDisciplines() || !saveSchedules()) {
          showFeedback(disciplineFeedback, "Não foi possível concluir a exclusão.");
          return;
        }
        returnToDisciplineList();
        clearFeedback(disciplineFeedback);
        renderDisciplines();
        updateDisciplineSelect();
        renderSchedule();
      }
    );
  });

  document.querySelector("#show-disciplines").addEventListener("click", openDisciplineDialog);
  document.querySelector("#show-discipline-form").addEventListener("click", openDisciplineCreate);
  document.querySelector("#close-discipline-dialog").addEventListener("click", closeDisciplineDialog);
  document.querySelector("#cancel-discipline-form").addEventListener("click", returnToDisciplineList);
  document.querySelector("#close-discipline-form-screen").addEventListener("click", returnToDisciplineList);
  document.querySelector("#cancel-discipline-delete").addEventListener("click", () => {
    disciplineConfirmationAction = null;
    showDisciplineScreen(disciplineConfirmationReturnScreen);
  });
  document.querySelector("#confirm-discipline-delete").addEventListener("click", () => {
    const action = disciplineConfirmationAction;
    disciplineConfirmationAction = null;
    if (action) {
      action();
    }
  });
  document.querySelector("#show-schedule-form").addEventListener("click", openScheduleCreate);
  dayFilterTrigger.addEventListener("click", () => {
    setDayFilterMenuOpen(dayFilterMenu.hidden);
  });
  dayFilterInputs.forEach((input) => {
    input.addEventListener("change", () => {
      const selectedDay = Number(input.dataset.scheduleDay);
      const nextDays = new Set(visibleDays);
      if (input.checked) {
        nextDays.add(selectedDay);
      } else {
        nextDays.delete(selectedDay);
      }
      setVisibleDays(nextDays);
    });
  });
  showAllScheduleDaysButton.addEventListener("click", () => {
    setVisibleDays(days.map((day) => day.value));
  });
  showWeekdaysScheduleDaysButton.addEventListener("click", () => {
    setVisibleDays(days.filter((day) => day.value >= 1 && day.value <= 5).map((day) => day.value));
  });
  showDaysWithSchedulesButton.addEventListener("click", () => {
    setVisibleDays(new Set(schedules.map((item) => item.day)));
  });
  document.addEventListener("click", (event) => {
    if (!dayFilterContainer.contains(event.target)) {
      setDayFilterMenuOpen(false);
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !dayFilterMenu.hidden) {
      setDayFilterMenuOpen(false);
      dayFilterTrigger.focus();
    }
  });
  clearSchedulesButton.addEventListener("click", () => {
    if (schedules.length === 0) {
      return;
    }
    openConfirmation(
      "Tem certeza que deseja remover todos os horários? Esta ação não pode ser desfeita. As disciplinas serão mantidas.",
      () => {
        const previousSchedules = schedules;
        schedules = [];
        if (!saveSchedules()) {
          schedules = previousSchedules;
          return;
        }
        renderSchedule();
      },
      "Limpar horários"
    );
  });
  document.querySelector("#close-schedule-dialog").addEventListener("click", closeScheduleDialog);
  document.querySelector("#cancel-schedule-form").addEventListener("click", () => {
    if (editingScheduleId) {
      openScheduleDetails(editingScheduleId);
      return;
    }
    closeScheduleDialog();
  });
  editScheduleDetailsButton.addEventListener("click", () => {
    if (editingScheduleId) {
      openScheduleEdit(editingScheduleId);
    }
  });

  grid.addEventListener("click", (event) => {
    const card = event.target.closest("[data-schedule-id]");
    if (card) {
      openScheduleDetails(card.dataset.scheduleId);
    }
  });

  deleteScheduleButton.addEventListener("click", () => {
    if (!editingScheduleId) {
      return;
    }
    openConfirmation("Deseja excluir este horário?", () => {
      schedules = schedules.filter((item) => item.id !== editingScheduleId);
      if (!saveSchedules()) {
        showFeedback(scheduleFeedback, "Não foi possível excluir o horário.");
        return;
      }
      renderSchedule();
      closeScheduleDialog();
    });
  });

  document.querySelector("#confirmation-cancel").addEventListener("click", closeConfirmation);
  document.querySelector("#confirmation-delete").addEventListener("click", () => {
    const action = confirmationAction;
    closeConfirmation();
    if (action) {
      action();
    }
  });
  confirmationDialog.addEventListener("click", (event) => {
    if (event.target === confirmationDialog) {
      closeConfirmation();
    }
  });

  [scheduleDialog, disciplineDialog].forEach((dialog) => {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) {
        dialog.close();
      }
    });
  });

  renderDisciplines();
  updateDisciplineSelect();
  syncDayFilterControls();
  renderSchedule();
  hydrateAcademicSchedules();
  setInterval(updateCurrentTimeMarker, 60_000);
})();
