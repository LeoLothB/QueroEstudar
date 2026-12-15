(() => {
  const storageKey = "queroestudar.calendar-events";
  const categoriesStorageKey = "queroestudar.calendar-categories";
  const grid = document.querySelector("#calendar-grid");
  const monthLabel = document.querySelector("#calendar-month");
  const weekView = document.querySelector("#calendar-week-view");
  const weekGridViewport = document.querySelector("#calendar-week-grid-viewport");
  const weekGrid = document.querySelector("#calendar-week-grid");
  const categoryFilter = document.querySelector("#calendar-category-filter");
  const categoryFilterButton = document.querySelector("#toggle-category-filter");
  const categoryFilterPanel = document.querySelector("#category-filter-panel");
  const categoryFilterAll = document.querySelector("#category-filter-all");
  const categoryFilterOptions = document.querySelector("#category-filter-options");
  const categoryFilterEmpty = document.querySelector("#category-filter-empty");
  const categoryFilterCount = document.querySelector("#category-filter-count");
  const manageCategoriesButton = document.querySelector("#manage-categories");
  const categoryManagerDialog = document.querySelector("#category-manager-dialog");
  const categoryManagerForm = document.querySelector("#category-manager-form");
  const categoryManagerNameInput = document.querySelector("#category-manager-name");
  const categoryManagerFeedback = document.querySelector("#category-manager-feedback");
  const categoryManagerEmpty = document.querySelector("#category-manager-empty");
  const categoryManagerHint = document.querySelector("#category-manager-hint");
  const categoryManagerList = document.querySelector("#category-manager-list");
  const eventCategoryOptions = document.querySelector("#event-category-options");
  const eventCategoryEmpty = document.querySelector("#event-category-empty");
  const showInlineCategoryFormButton = document.querySelector("#show-inline-category-form");
  const inlineCategoryForm = document.querySelector("#inline-category-form");
  const inlineCategoryNameInput = document.querySelector("#event-category-name");
  const addInlineCategoryButton = document.querySelector("#add-inline-category");
  const inlineCategoryFeedback = document.querySelector("#inline-category-feedback");
  const calendarViewButtons = Array.from(document.querySelectorAll("[data-calendar-view]"));
  const previousPeriodButton = document.querySelector("#previous-month");
  const nextPeriodButton = document.querySelector("#next-month");
  const todayButton = document.querySelector("#go-to-today");
  const dialog = document.querySelector("#event-dialog");
  const selectedDateTitle = document.querySelector("#selected-date-title");
  const eventList = document.querySelector("#event-list");
  const eventForm = document.querySelector("#event-form");
  const eventFormHeading = document.querySelector("#event-form-heading");
  const eventFormSubmitButton = eventForm.querySelector('button[type="submit"]');
  const eventTitleInput = document.querySelector("#event-title");
  const eventTimeInput = document.querySelector("#event-time");
  const eventColorInput = document.querySelector("#event-color");
  const colorPresets = Array.from(document.querySelectorAll("[data-event-color]"));
  const eventNotesInput = document.querySelector("#event-notes");
  const emptyState = document.querySelector("#event-empty-state");
  const status = document.querySelector("#calendar-status");
  const today = new Date();
  const calendarQuery = new URLSearchParams(window.location.search);
  const requestedDeadlineDate = calendarQuery.get("date");
  const requestedView = calendarQuery.get("view");
  let displayedMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  let displayedWeekStart = getWeekStart(today);
  let calendarView = "month";
  let selectedDate = null;
  let editingEventId = null;
  let events = loadEvents();
  let categories = loadCategories();
  let selectedCategoryIds = new Set();
  let selectedEventCategoryIds = new Set();
  let draggedCategoryId = null;
  let categoryDragPointerId = null;

  function createId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (character) => {
      const value = Math.floor(Math.random() * 16);
      return (character === "x" ? value : (value & 3) | 8).toString(16);
    });
  }

  async function hydrateAcademicCalendar() {
    if (!window.QueroEstudarApi) return;
    try {
      const data = await window.QueroEstudarApi.academic();
      events = (data.eventos || []).map((event) => ({
        id: event.id,
        title: event.title,
        date: typeof event.date === "string" ? event.date.slice(0, 10) : event.date,
        time: event.time,
        notes: event.notes,
        color: event.color,
        location: event.location,
        categoryIds: event.categoryIds || []
      }));
      categories = (data.categorias || []).map((category) => ({
        id: category.id,
        name: category.name
      }));
      renderCategoryFilter();
      renderEventCategoryOptions();
      renderCategoryManager();
      renderEvents();
      renderCurrentView();
    } catch (error) {
      status.hidden = false;
      status.textContent = "Não foi possível carregar o calendário do servidor.";
      console.error(error);
    }
  }

  function getWeekStart(date) {
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    start.setDate(start.getDate() - start.getDay());
    return start;
  }

  function dateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function parseDate(key) {
    const [year, month, day] = key.split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  function loadEvents() {
    try {
      const storedEvents = JSON.parse(localStorage.getItem(storageKey) || "[]");
      if (!Array.isArray(storedEvents)) {
        throw new Error("Os eventos salvos estão em um formato inválido.");
      }
      return storedEvents.filter((event) =>
        event && typeof event.id === "string" &&
        typeof event.date === "string" &&
        typeof event.title === "string"
      );
    } catch (error) {
      status.hidden = false;
      status.textContent = "Não foi possível carregar os eventos salvos. Você ainda pode adicionar eventos nesta sessão.";
      console.error("Erro ao carregar eventos do calendário:", error);
      return [];
    }
  }

  function saveEvents() {
    if (window.QueroEstudarApi) {
      window.QueroEstudarApi.syncAcademic({ eventos: events, categorias: categories })
        .then(() => {
          status.hidden = true;
          status.textContent = "";
          window.dispatchEvent(new CustomEvent("calendar-events-changed"));
        })
        .catch((error) => {
          status.hidden = false;
          status.textContent = "Não foi possível salvar os eventos no servidor.";
          console.error(error);
        });
      return true;
    }
    return false;
  }

  function loadCategories() {
    try {
      const storedCategories = JSON.parse(localStorage.getItem(categoriesStorageKey) || "[]");
      if (!Array.isArray(storedCategories)) {
        throw new Error("As categorias salvas estão em um formato inválido.");
      }
      const hasSavedOrder = storedCategories.every((category) =>
        category && Number.isInteger(category.order) && category.order >= 0
      );
      const loadedCategories = storedCategories
        .filter((category) =>
          category && typeof category.id === "string" &&
          typeof category.name === "string" && category.name.trim()
        )
        .map((category) => ({
          id: category.id,
          name: category.name.trim(),
          order: category.order
        }));
      loadedCategories.sort(hasSavedOrder
        ? (first, second) => first.order - second.order
        : (first, second) => first.name.localeCompare(second.name, "pt-BR")
      );
      return loadedCategories.map(({ id, name }) => ({ id, name }));
    } catch (error) {
      status.hidden = false;
      status.textContent = "Não foi possível carregar as categorias salvas.";
      console.error("Erro ao carregar categorias do calendário:", error);
      return [];
    }
  }

  function saveCategories() {
    if (window.QueroEstudarApi) {
      window.QueroEstudarApi.syncAcademic({ categorias: categories, eventos: events })
        .then(() => {
          status.hidden = true;
          status.textContent = "";
        })
        .catch((error) => {
          status.hidden = false;
          status.textContent = "Não foi possível salvar as categorias no servidor.";
          console.error(error);
        });
      return true;
    }
    return false;
  }

  function getEventCategoryIds(event) {
    if (!Array.isArray(event.categoryIds)) {
      return [];
    }
    return event.categoryIds.filter((id) =>
      typeof id === "string" && categories.some((category) => category.id === id)
    );
  }

  function eventMatchesCategoryFilter(event) {
    return selectedCategoryIds.size === 0 ||
      getEventCategoryIds(event).some((id) => selectedCategoryIds.has(id));
  }

  function getCategoryEventCountsForCurrentMonth() {
    const periodDate = calendarView === "week" ? displayedWeekStart : displayedMonth;
    const monthKey = `${periodDate.getFullYear()}-${String(periodDate.getMonth() + 1).padStart(2, "0")}`;
    const counts = new Map(categories.map((category) => [category.id, 0]));
    events.forEach((event) => {
      if (typeof event.date !== "string" || event.date.slice(0, 7) !== monthKey) {
        return;
      }
      getEventCategoryIds(event).forEach((categoryId) => {
        counts.set(categoryId, counts.get(categoryId) + 1);
      });
    });
    return counts;
  }

  function createCategoryOption(category, checked, eventCount = null) {
    const label = document.createElement("label");
    label.className = "category-option";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.dataset.categoryId = category.id;
    checkbox.checked = checked;
    const name = document.createElement("span");
    name.className = "category-option-name";
    name.textContent = category.name;
    label.append(checkbox, name);
    if (eventCount !== null) {
      const count = document.createElement("span");
      count.className = "category-option-count";
      count.textContent = String(eventCount);
      label.append(count);
    }
    return label;
  }

  function renderCategoryFilter() {
    categoryFilterOptions.replaceChildren();
    const eventCounts = getCategoryEventCountsForCurrentMonth();
    const visibleCategories = categories.filter(
      (category) => eventCounts.get(category.id) > 0
    );
    const visibleCategoryIds = new Set(
      visibleCategories.map((category) => category.id)
    );
    Array.from(selectedCategoryIds).forEach((categoryId) => {
      if (!visibleCategoryIds.has(categoryId)) {
        selectedCategoryIds.delete(categoryId);
      }
    });
    categoryFilterAll.checked = selectedCategoryIds.size === 0;
    categoryFilterEmpty.hidden = visibleCategories.length > 0;
    categoryFilterEmpty.textContent = categories.length === 0
      ? "Nenhuma categoria criada."
      : "Nenhuma categoria tem eventos neste mês.";
    categoryFilterCount.hidden = selectedCategoryIds.size === 0;
    categoryFilterCount.textContent = String(selectedCategoryIds.size);
    visibleCategories.forEach((category) => {
      categoryFilterOptions.append(
        createCategoryOption(
          category,
          selectedCategoryIds.has(category.id),
          eventCounts.get(category.id)
        )
      );
    });
  }

  function renderEventCategoryOptions() {
    eventCategoryOptions.replaceChildren();
    eventCategoryEmpty.hidden = categories.length > 0;
    categories.forEach((category) => {
      eventCategoryOptions.append(
        createCategoryOption(category, selectedEventCategoryIds.has(category.id))
      );
    });
  }

  function renderCategoryManager() {
    categoryManagerList.replaceChildren();
    categoryManagerEmpty.hidden = categories.length > 0;
    categoryManagerHint.hidden = categories.length === 0;
    categories.forEach((category) => {
      const item = document.createElement("li");
      item.className = "category-manager-item";
      item.dataset.categoryId = category.id;
      const dragHandle = document.createElement("button");
      dragHandle.className = "category-manager-drag-handle";
      dragHandle.type = "button";
      dragHandle.dataset.categoryId = category.id;
      dragHandle.setAttribute(
        "aria-label",
        `Reordenar ${category.name}. Use as setas para mudar a posição.`
      );
      dragHandle.setAttribute("aria-keyshortcuts", "ArrowUp ArrowDown");
      dragHandle.title = "Arraste ou use as setas para reordenar";
      dragHandle.innerHTML = '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="5" cy="4" r="1.25"/><circle cx="11" cy="4" r="1.25"/><circle cx="5" cy="8" r="1.25"/><circle cx="11" cy="8" r="1.25"/><circle cx="5" cy="12" r="1.25"/><circle cx="11" cy="12" r="1.25"/></svg>';
      dragHandle.addEventListener("keydown", (event) => {
        const direction = event.key === "ArrowUp"
          ? -1
          : event.key === "ArrowDown"
            ? 1
            : 0;
        if (!direction) {
          return;
        }
        event.preventDefault();
        const currentIndex = categories.findIndex(
          (savedCategory) => savedCategory.id === category.id
        );
        moveCategoryToIndex(category.id, currentIndex + direction);
      });
      const name = document.createElement("span");
      name.textContent = category.name;
      const remove = document.createElement("button");
      remove.className = "category-manager-remove";
      remove.type = "button";
      remove.setAttribute("aria-label", `Excluir categoria ${category.name}`);
      remove.title = `Excluir categoria ${category.name}`;
      remove.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M5 7l1 14h12l1-14M9 7V4h6v3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      remove.addEventListener("click", () => removeCategory(category));
      item.append(dragHandle, name, remove);
      categoryManagerList.append(item);
    });
  }

  function moveCategoryToIndex(categoryId, newIndex, restoreHandleFocus = true) {
    const currentIndex = categories.findIndex(
      (category) => category.id === categoryId
    );
    if (
      currentIndex < 0 ||
      newIndex < 0 ||
      newIndex >= categories.length ||
      currentIndex === newIndex
    ) {
      return;
    }

    const [category] = categories.splice(currentIndex, 1);
    categories.splice(newIndex, 0, category);
    const saved = saveCategories();
    categoryManagerFeedback.hidden = saved;
    categoryManagerFeedback.textContent = saved
      ? ""
      : "A ordem mudou nesta sessão, mas não foi possível salvá-la.";
    renderCategoryFilter();
    renderEventCategoryOptions();
    renderCategoryManager();
    if (restoreHandleFocus) {
      const handle = Array.from(
        categoryManagerList.querySelectorAll(".category-manager-drag-handle")
      ).find((button) => button.dataset.categoryId === categoryId);
      if (handle) {
        handle.focus();
      }
    }
  }

  function clearCategoryDragState() {
    draggedCategoryId = null;
    categoryDragPointerId = null;
    categoryManagerList.querySelectorAll(
      ".is-dragging, .drop-before, .drop-after"
    ).forEach((item) => {
      item.classList.remove("is-dragging", "drop-before", "drop-after");
    });
  }

  categoryManagerList.addEventListener("pointerdown", (event) => {
    const handle = event.target.closest(".category-manager-drag-handle");
    if (!handle || event.button !== 0) {
      return;
    }
    event.preventDefault();
    draggedCategoryId = handle.dataset.categoryId;
    categoryDragPointerId = event.pointerId;
    handle.closest(".category-manager-item").classList.add("is-dragging");
    handle.setPointerCapture(event.pointerId);
  });

  categoryManagerList.addEventListener("pointermove", (event) => {
    if (!draggedCategoryId || event.pointerId !== categoryDragPointerId) {
      return;
    }
    const hoveredElement = document.elementFromPoint(event.clientX, event.clientY);
    const target = hoveredElement && hoveredElement.closest(".category-manager-item");
    if (
      !target ||
      !categoryManagerList.contains(target) ||
      target.dataset.categoryId === draggedCategoryId
    ) {
      categoryManagerList.querySelectorAll(
        ".drop-before, .drop-after"
      ).forEach((dropTarget) => {
        dropTarget.classList.remove("drop-before", "drop-after");
      });
      return;
    }
    const bounds = target.getBoundingClientRect();
    const dropBefore = event.clientY < bounds.top + bounds.height / 2 - 2;
    categoryManagerList.querySelectorAll(
      ".drop-before, .drop-after"
    ).forEach((dropTarget) => {
      dropTarget.classList.remove("drop-before", "drop-after");
    });
    target.classList.add(dropBefore ? "drop-before" : "drop-after");
  });

  categoryManagerList.addEventListener("pointerup", (event) => {
    if (!draggedCategoryId || event.pointerId !== categoryDragPointerId) {
      return;
    }
    const hoveredElement = document.elementFromPoint(event.clientX, event.clientY);
    const target = hoveredElement && hoveredElement.closest(".category-manager-item");
    const isValidTarget = target &&
      categoryManagerList.contains(target) &&
      target.dataset.categoryId !== draggedCategoryId;
    const draggedIndex = categories.findIndex(
      (category) => category.id === draggedCategoryId
    );
    let newIndex = draggedIndex;
    if (isValidTarget) {
      const targetIndex = categories.findIndex(
        (category) => category.id === target.dataset.categoryId
      );
      const bounds = target.getBoundingClientRect();
      const dropBefore = event.clientY < bounds.top + bounds.height / 2 - 2;
      newIndex = targetIndex + (dropBefore ? 0 : 1);
      if (draggedIndex < newIndex) {
        newIndex -= 1;
      }
    }
    const categoryId = draggedCategoryId;
    clearCategoryDragState();
    if (isValidTarget && newIndex !== draggedIndex) {
      moveCategoryToIndex(categoryId, newIndex, false);
    }
  });

  categoryManagerList.addEventListener("pointercancel", clearCategoryDragState);

  function createCategory(rawName, feedback) {
    feedback.hidden = true;
    feedback.textContent = "";
    const name = rawName.trim();
    if (!name) {
      feedback.textContent = "Informe o nome da categoria.";
      feedback.hidden = false;
      return null;
    }
    const normalizedName = name.toLocaleLowerCase("pt-BR");
    if (categories.some((category) =>
      category.name.toLocaleLowerCase("pt-BR") === normalizedName
    )) {
      feedback.textContent = "Já existe uma categoria com esse nome.";
      feedback.hidden = false;
      return null;
    }

    const category = {
      id: createId(),
      name
    };
    categories.push(category);
    saveCategories();
    renderCategoryFilter();
    renderEventCategoryOptions();
    renderCategoryManager();
    return category;
  }

  function removeCategory(category) {
    const affectedEvents = events.filter((event) =>
      getEventCategoryIds(event).includes(category.id)
    ).length;
    const confirmation = affectedEvents
      ? `Excluir "${category.name}"? ${affectedEvents} evento(s) perderão essa categoria.`
      : `Excluir a categoria "${category.name}"?`;
    if (!window.confirm(confirmation)) {
      return;
    }

    categories = categories.filter((savedCategory) => savedCategory.id !== category.id);
    selectedCategoryIds.delete(category.id);
    selectedEventCategoryIds.delete(category.id);
    events = events.map((event) => {
      if (!Array.isArray(event.categoryIds) || !event.categoryIds.includes(category.id)) {
        return event;
      }
      return {
        ...event,
        categoryIds: event.categoryIds.filter((id) => id !== category.id)
      };
    });
    const categoriesSaved = saveCategories();
    const eventsSaved = saveEvents();
    if (!categoriesSaved || !eventsSaved) {
      status.hidden = false;
      status.textContent = !categoriesSaved && !eventsSaved
        ? "Não foi possível salvar a remoção da categoria nem atualizar os eventos."
        : !categoriesSaved
          ? "Não foi possível salvar a lista de categorias. A alteração pode não ser mantida após recarregar."
          : "A categoria foi removida, mas não foi possível salvar a atualização dos eventos.";
    }
    renderCategoryFilter();
    renderEventCategoryOptions();
    renderCategoryManager();
    renderEvents();
    renderCurrentView();
  }

  function validateEventTitle() {
    const title = eventTitleInput.value;
    const containsOnlyWhitespace = title.length > 0 && title.trim().length === 0;
    const validationMessage = title.length === 0
      ? "Informe o título do evento."
      : containsOnlyWhitespace
        ? "O título não pode conter apenas espaços."
        : "";
    eventTitleInput.setCustomValidity(validationMessage);
  }

  function validateCategoryName(input) {
    const value = input.value;
    const validationMessage = value.length === 0
      ? "Informe o nome da categoria."
      : value.trim().length === 0
        ? "O nome da categoria não pode conter apenas espaços."
        : "";
    input.setCustomValidity(validationMessage);
  }

  function getEventColor(event) {
    return /^#[0-9a-f]{6}$/i.test(event.color || "") ? event.color : "#e8a45b";
  }

  function getEventTextColor(color) {
    const red = parseInt(color.slice(1, 3), 16) / 255;
    const green = parseInt(color.slice(3, 5), 16) / 255;
    const blue = parseInt(color.slice(5, 7), 16) / 255;
    const linearize = (channel) => channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
    const luminance = 0.2126 * linearize(red) +
      0.7152 * linearize(green) +
      0.0722 * linearize(blue);
    return luminance > 0.179 ? "#100e0c" : "#ffffff";
  }

  function syncColorPresetSelection() {
    colorPresets.forEach((preset) => {
      preset.setAttribute("aria-pressed", String(
        preset.dataset.eventColor === eventColorInput.value
      ));
    });
  }

  function renderCalendar() {
    const monthText = new Intl.DateTimeFormat("pt-BR", {
      month: "long",
      year: "numeric"
    }).format(displayedMonth);
    monthLabel.textContent = monthText.charAt(0).toLocaleUpperCase("pt-BR") + monthText.slice(1);
    grid.querySelectorAll('[role="gridcell"]').forEach((cell) => cell.remove());

    const firstOfMonth = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth(), 1);
    const sundayOffset = firstOfMonth.getDay();
    const gridStart = new Date(firstOfMonth);
    gridStart.setDate(firstOfMonth.getDate() - sundayOffset);
    const cellCount = 6 * 7;
    const todayKey = dateKey(new Date());
    const fragment = document.createDocumentFragment();

    for (let index = 0; index < cellCount; index += 1) {
      const date = new Date(gridStart);
      date.setDate(gridStart.getDate() + index);
      const key = dateKey(date);
      const dayEvents = events.filter((event) =>
        event.date === key && eventMatchesCategoryFilter(event)
      );
      const cell = document.createElement("button");
      cell.className = "calendar-day";
      cell.type = "button";
      cell.setAttribute("role", "gridcell");
      cell.setAttribute("aria-label", `${new Intl.DateTimeFormat("pt-BR", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
      }).format(date)}${dayEvents.length ? `, ${dayEvents.length} evento${dayEvents.length === 1 ? "" : "s"}` : ""}`);
      cell.dataset.date = key;

      if (date.getMonth() !== displayedMonth.getMonth()) {
        cell.classList.add("is-outside-month");
      }
      if (date.getDay() === 6) {
        cell.classList.add("is-saturday");
      } else if (date.getDay() === 0) {
        cell.classList.add("is-sunday");
      }
      if (key === todayKey) {
        cell.classList.add("is-today");
        cell.setAttribute("aria-current", "date");
      }

      const number = document.createElement("span");
      number.className = "calendar-day-number";
      number.textContent = String(date.getDate());
      cell.append(number);

      if (dayEvents.length) {
        const previews = document.createElement("span");
        previews.className = "calendar-event-previews";
        dayEvents.slice(0, 2).forEach((event) => {
          const preview = document.createElement("span");
          preview.className = "calendar-event-preview";
          const color = getEventColor(event);
          preview.style.backgroundColor = color;
          preview.style.color = getEventTextColor(color);
          if (event.time) {
            const time = document.createElement("span");
            time.className = "calendar-event-preview-time";
            time.textContent = event.time;
            preview.append(time);
          }
          const title = document.createElement("span");
          title.className = "calendar-event-preview-title";
          title.textContent = event.title;
          preview.append(title);
          previews.append(preview);
        });
        if (dayEvents.length > 2) {
          const more = document.createElement("span");
          more.className = "calendar-event-more";
          more.textContent = `+${dayEvents.length - 2} mais`;
          previews.append(more);
        }
        cell.append(previews);
      }
      fragment.append(cell);
    }
    grid.append(fragment);
  }

  function formatWeekRange() {
    const weekEnd = new Date(displayedWeekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    const startYear = displayedWeekStart.getFullYear();
    const endYear = weekEnd.getFullYear();
    const formatMonth = (date) => new Intl.DateTimeFormat("pt-BR", {
      month: "long"
    }).format(date);

    if (startYear === endYear && displayedWeekStart.getMonth() === weekEnd.getMonth()) {
      return `${displayedWeekStart.getDate()} a ${weekEnd.getDate()} de ${formatMonth(weekEnd)} de ${endYear}`;
    }
    if (startYear === endYear) {
      return `${displayedWeekStart.getDate()} de ${formatMonth(displayedWeekStart)} a ${weekEnd.getDate()} de ${formatMonth(weekEnd)} de ${endYear}`;
    }
    return `${displayedWeekStart.getDate()} de ${formatMonth(displayedWeekStart)} de ${startYear} a ${weekEnd.getDate()} de ${formatMonth(weekEnd)} de ${endYear}`;
  }

  function updateScrollHint(frame, scrollArea) {
    const hasMore = scrollArea.scrollHeight > scrollArea.clientHeight + 1;
    const atBottom = scrollArea.scrollTop + scrollArea.clientHeight >= scrollArea.scrollHeight - 1;
    frame.classList.toggle("has-more", hasMore && !atBottom);
  }

  function createWeekEvent(event, date) {
    const item = document.createElement("button");
    item.className = "calendar-week-event";
    item.type = "button";
    item.setAttribute("aria-label", `${event.time ? `Às ${event.time}, ` : ""}${event.title}${event.notes ? `: ${event.notes}` : ""}`);
    item.title = event.title;
    item.addEventListener("click", () => openDate(date));

    const title = document.createElement("span");
    title.className = "calendar-week-event-title";
    const color = getEventColor(event);
    title.style.backgroundColor = color;
    title.style.color = getEventTextColor(color);

    if (event.time) {
      const time = document.createElement("span");
      time.className = "calendar-week-event-time";
      time.textContent = event.time;
      title.append(time);
    }

    const name = document.createElement("span");
    name.className = "calendar-week-event-name";
    name.textContent = event.title;
    title.append(name);
    item.append(title);
    return item;
  }

  function createWeekDay(date) {
    const key = dateKey(date);
    const dayEvents = events.filter((event) =>
      event.date === key && eventMatchesCategoryFilter(event)
    );
    const orderedEvents = dayEvents.sort((first, second) => {
      if (!first.time) {
        return second.time ? -1 : 0;
      }
      if (!second.time) {
        return 1;
      }
      return first.time.localeCompare(second.time);
    });
    const day = document.createElement("section");
    day.className = "calendar-week-day";
    day.setAttribute("aria-label", new Intl.DateTimeFormat("pt-BR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    }).format(date));

    if (date.getDay() === 6) {
      day.classList.add("is-saturday");
    } else if (date.getDay() === 0) {
      day.classList.add("is-sunday");
    }
    if (key === dateKey(new Date())) {
      day.classList.add("is-today");
    }
    if (requestedDeadlineDate && key === requestedDeadlineDate) {
      day.classList.add("is-notification-target");
    }

    const heading = document.createElement("button");
    heading.className = "calendar-week-day-heading";
    heading.type = "button";
    heading.addEventListener("click", () => openDate(date));
    const dayName = document.createElement("span");
    dayName.className = "calendar-week-day-name";
    const weekdayText = new Intl.DateTimeFormat("pt-BR", {
      weekday: "short"
    }).format(date);
    dayName.textContent = weekdayText.charAt(0).toLocaleUpperCase("pt-BR") + weekdayText.slice(1);
    const dayNumber = document.createElement("span");
    dayNumber.className = "calendar-week-day-number";
    dayNumber.textContent = new Intl.DateTimeFormat("pt-BR", {
      day: "numeric",
      month: "short"
    }).format(date);
    heading.append(dayName, dayNumber);
    day.append(heading);

    const scrollFrame = document.createElement("div");
    scrollFrame.className = "calendar-week-day-scroll-frame";
    const scrollArea = document.createElement("div");
    scrollArea.className = "calendar-week-day-scroll";
    scrollArea.tabIndex = 0;
    scrollArea.setAttribute("role", "region");
    scrollArea.setAttribute("aria-label", `Eventos de ${day.getAttribute("aria-label")}`);

    if (orderedEvents.length === 0) {
      const empty = document.createElement("p");
      empty.className = "calendar-week-empty";
      empty.textContent = selectedCategoryIds.size
        ? "Sem eventos nas categorias selecionadas"
        : "Sem eventos";
      scrollArea.append(empty);
    } else {
      orderedEvents.forEach((event) => scrollArea.append(createWeekEvent(event, date)));
    }

    scrollArea.addEventListener("scroll", () => updateScrollHint(scrollFrame, scrollArea));
    scrollFrame.append(scrollArea);
    day.append(scrollFrame);
    requestAnimationFrame(() => updateScrollHint(scrollFrame, scrollArea));
    return day;
  }

  function renderWeekView() {
    const weekRange = formatWeekRange();
    monthLabel.textContent = weekRange.charAt(0).toLocaleUpperCase("pt-BR") + weekRange.slice(1);
    weekGrid.replaceChildren();

    for (let index = 0; index < 7; index += 1) {
      const date = new Date(displayedWeekStart);
      date.setDate(displayedWeekStart.getDate() + index);
      weekGrid.append(createWeekDay(date));
    }
    weekGrid.setAttribute("aria-label", `Semana de ${weekRange}`);
  }

  function renderCurrentView() {
    const isWeekView = calendarView === "week";
    grid.hidden = isWeekView;
    weekView.hidden = !isWeekView;
    weekGridViewport.hidden = !isWeekView;

    calendarViewButtons.forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.calendarView === calendarView));
    });
    previousPeriodButton.setAttribute("aria-label", isWeekView ? "Semana anterior" : "Mês anterior");
    previousPeriodButton.title = isWeekView ? "Semana anterior" : "Mês anterior";
    nextPeriodButton.setAttribute("aria-label", isWeekView ? "Próxima semana" : "Próximo mês");
    nextPeriodButton.title = isWeekView ? "Próxima semana" : "Próximo mês";
    todayButton.textContent = isWeekView ? "Esta semana" : "Hoje";

    if (isWeekView) {
      renderWeekView();
    } else {
      renderCalendar();
    }
  }

  function renderEvents() {
    eventList.replaceChildren();
    const dayEvents = events
      .filter((event) =>
        event.date === selectedDate && eventMatchesCategoryFilter(event)
      )
      .sort((first, second) => (first.time || "").localeCompare(second.time || ""));
    emptyState.hidden = dayEvents.length > 0;
    emptyState.textContent = selectedCategoryIds.size
      ? "Nenhum evento corresponde às categorias selecionadas."
      : "Nenhum evento para este dia.";

    dayEvents.forEach((event) => {
      const item = document.createElement("li");
      item.className = "event-list-item";
      const color = getEventColor(event);
      item.style.borderLeftColor = color;
      item.style.backgroundColor = color;
      item.style.color = getEventTextColor(color);
      const details = document.createElement("button");
      details.className = "event-list-open";
      details.type = "button";
      const eventCategoryIds = new Set(getEventCategoryIds(event));
      const eventCategoryNames = categories
        .filter((category) => eventCategoryIds.has(category.id))
        .map((category) => category.name);
      details.setAttribute(
        "aria-label",
        eventCategoryNames.length
          ? `Editar ${event.title}. Categorias: ${eventCategoryNames.join(", ")}`
          : `Editar ${event.title}`
      );
      details.addEventListener("click", () => showEventForm(event));
      const title = document.createElement("span");
      title.className = "event-list-title";
      title.textContent = event.title;
      details.append(title);
      if (event.time) {
        const time = document.createElement("span");
        time.className = "event-list-time";
        time.textContent = event.time;
        details.append(time);
      }
      if (eventCategoryNames.length) {
        const categoryList = document.createElement("span");
        categoryList.className = "event-list-categories";
        eventCategoryNames.forEach((name) => {
          const category = document.createElement("span");
          category.className = "event-list-category";
          category.textContent = name;
          categoryList.append(category);
        });
        details.append(categoryList);
      }
      if (event.notes) {
        const notes = document.createElement("span");
        notes.className = "event-list-notes";
        notes.textContent = event.notes;
        details.append(notes);
      }
      const actions = document.createElement("div");
      actions.className = "event-list-actions";
      const edit = document.createElement("button");
      edit.className = "event-list-action-button";
      edit.type = "button";
      edit.setAttribute("aria-label", `Editar ${event.title}`);
      edit.title = `Editar ${event.title}`;
      edit.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m15 5 4 4M4 20l4.2-.8L19.5 7.9a2.8 2.8 0 0 0-4-4L4.8 14.6 4 20Z" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      edit.addEventListener("click", () => showEventForm(event));
      const remove = document.createElement("button");
      remove.className = "event-list-action-button event-list-remove-button";
      remove.type = "button";
      remove.setAttribute("aria-label", `Remover ${event.title}`);
      remove.title = `Remover ${event.title}`;
      remove.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M5 7l1 14h12l1-14M9 7V4h6v3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      remove.addEventListener("click", () => {
        events = events.filter((savedEvent) => savedEvent.id !== event.id);
        saveEvents();
        renderEvents();
        renderCategoryFilter();
        renderCurrentView();
      });
      actions.append(edit, remove);
      item.append(details, actions);
      eventList.append(item);
    });
  }

  function showEventForm(eventToEdit = null) {
    editingEventId = eventToEdit ? eventToEdit.id : null;
    selectedEventCategoryIds = new Set(
      eventToEdit ? getEventCategoryIds(eventToEdit) : []
    );
    eventForm.reset();
    eventFormHeading.textContent = eventToEdit ? "Editar evento" : "Adicionar evento";
    eventFormSubmitButton.textContent = eventToEdit ? "Salvar alterações" : "Salvar evento";
    inlineCategoryForm.hidden = true;
    inlineCategoryNameInput.setCustomValidity("");
    showInlineCategoryFormButton.textContent = "Criar categoria";
    inlineCategoryFeedback.hidden = true;
    renderEventCategoryOptions();

    if (eventToEdit) {
      eventTitleInput.value = eventToEdit.title;
      eventTimeInput.value = eventToEdit.time || "";
      eventColorInput.value = getEventColor(eventToEdit);
      eventNotesInput.value = eventToEdit.notes || "";
      eventList.hidden = true;
      emptyState.hidden = true;
    } else {
      eventList.hidden = false;
      renderEvents();
    }

    syncColorPresetSelection();
    validateEventTitle();
    eventForm.hidden = false;
    document.querySelector("#show-event-form").hidden = true;
    eventTitleInput.focus();
  }

  function openDate(date) {
    selectedDate = dateKey(date);
    displayedWeekStart = getWeekStart(date);
    if (calendarView === "week") {
      displayedMonth = new Date(
        displayedWeekStart.getFullYear(),
        displayedWeekStart.getMonth(),
        1
      );
      renderCategoryFilter();
    }
    const selectedDateText = new Intl.DateTimeFormat("pt-BR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    }).format(date);
    selectedDateTitle.textContent =
      selectedDateText.charAt(0).toLocaleUpperCase("pt-BR") + selectedDateText.slice(1);
    editingEventId = null;
    selectedEventCategoryIds.clear();
    eventForm.reset();
    inlineCategoryForm.hidden = true;
    inlineCategoryNameInput.setCustomValidity("");
    showInlineCategoryFormButton.textContent = "Criar categoria";
    renderEventCategoryOptions();
    syncColorPresetSelection();
    eventForm.hidden = true;
    eventList.hidden = false;
    document.querySelector("#show-event-form").hidden = false;
    renderEvents();
    dialog.showModal();
  }

  grid.addEventListener("click", (event) => {
    const dayButton = event.target.closest(".calendar-day");
    if (dayButton) {
      openDate(parseDate(dayButton.dataset.date));
    }
  });

  previousPeriodButton.addEventListener("click", () => {
    if (calendarView === "week") {
      displayedWeekStart.setDate(displayedWeekStart.getDate() - 7);
      displayedMonth = new Date(displayedWeekStart.getFullYear(), displayedWeekStart.getMonth(), 1);
    } else {
      displayedMonth.setMonth(displayedMonth.getMonth() - 1);
      displayedWeekStart = getWeekStart(displayedMonth);
    }
    renderCategoryFilter();
    renderCurrentView();
  });
  nextPeriodButton.addEventListener("click", () => {
    if (calendarView === "week") {
      displayedWeekStart.setDate(displayedWeekStart.getDate() + 7);
      displayedMonth = new Date(displayedWeekStart.getFullYear(), displayedWeekStart.getMonth(), 1);
    } else {
      displayedMonth.setMonth(displayedMonth.getMonth() + 1);
      displayedWeekStart = getWeekStart(displayedMonth);
    }
    renderCategoryFilter();
    renderCurrentView();
  });
  calendarViewButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const nextView = button.dataset.calendarView;
      if (nextView === "month" && calendarView === "week") {
        displayedMonth = new Date(displayedWeekStart.getFullYear(), displayedWeekStart.getMonth(), 1);
      } else if (nextView === "week" && calendarView === "month") {
        displayedMonth = new Date(
          displayedWeekStart.getFullYear(),
          displayedWeekStart.getMonth(),
          1
        );
      }
      calendarView = nextView;
      renderCategoryFilter();
      renderCurrentView();
    });
  });
  todayButton.addEventListener("click", () => {
    const currentDate = new Date();
    displayedMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
    displayedWeekStart = getWeekStart(currentDate);
    renderCategoryFilter();
    if (calendarView === "week") {
      renderCurrentView();
    } else {
      renderCurrentView();
      openDate(currentDate);
    }
  });
  document.querySelector("#close-event-dialog").addEventListener("click", () => dialog.close());
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      dialog.close();
    }
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      dialog.close();
    }
  });
  document.querySelector("#show-event-form").addEventListener("click", () => {
    showEventForm();
  });
  document.querySelector("#cancel-event-form").addEventListener("click", () => {
    editingEventId = null;
    selectedEventCategoryIds.clear();
    eventForm.reset();
    inlineCategoryForm.hidden = true;
    inlineCategoryNameInput.setCustomValidity("");
    showInlineCategoryFormButton.textContent = "Criar categoria";
    syncColorPresetSelection();
    renderEventCategoryOptions();
    eventForm.hidden = true;
    eventList.hidden = false;
    document.querySelector("#show-event-form").hidden = false;
    renderEvents();
  });
  eventForm.addEventListener("reset", () => {
    eventTitleInput.setCustomValidity("Informe o título do evento.");
  });
  eventTitleInput.addEventListener("input", validateEventTitle);
  validateEventTitle();
  colorPresets.forEach((preset) => {
    preset.addEventListener("click", () => {
      eventColorInput.value = preset.dataset.eventColor;
      syncColorPresetSelection();
    });
  });
  eventColorInput.addEventListener("input", syncColorPresetSelection);
  eventColorInput.addEventListener("change", syncColorPresetSelection);
  function refreshCategoryFilteredViews() {
    renderCurrentView();
    if (dialog.open) {
      renderEvents();
    }
  }

  categoryFilterButton.addEventListener("click", () => {
    const shouldOpen = categoryFilterPanel.hidden;
    categoryFilterPanel.hidden = !shouldOpen;
    categoryFilterButton.setAttribute("aria-expanded", String(shouldOpen));
  });
  categoryFilterAll.addEventListener("change", () => {
    if (categoryFilterAll.checked) {
      selectedCategoryIds.clear();
    }
    renderCategoryFilter();
    refreshCategoryFilteredViews();
  });
  categoryFilterOptions.addEventListener("change", (event) => {
    const checkbox = event.target.closest("input[data-category-id]");
    if (!checkbox) {
      return;
    }
    if (checkbox.checked) {
      selectedCategoryIds.add(checkbox.dataset.categoryId);
    } else {
      selectedCategoryIds.delete(checkbox.dataset.categoryId);
    }
    renderCategoryFilter();
    refreshCategoryFilteredViews();
  });
  eventCategoryOptions.addEventListener("change", (event) => {
    const checkbox = event.target.closest("input[data-category-id]");
    if (!checkbox) {
      return;
    }
    if (checkbox.checked) {
      selectedEventCategoryIds.add(checkbox.dataset.categoryId);
    } else {
      selectedEventCategoryIds.delete(checkbox.dataset.categoryId);
    }
  });
  document.addEventListener("click", (event) => {
    if (!categoryFilter.contains(event.target) && !categoryFilterPanel.hidden) {
      categoryFilterPanel.hidden = true;
      categoryFilterButton.setAttribute("aria-expanded", "false");
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !categoryFilterPanel.hidden) {
      categoryFilterPanel.hidden = true;
      categoryFilterButton.setAttribute("aria-expanded", "false");
      categoryFilterButton.focus();
    }
  });
  manageCategoriesButton.addEventListener("click", () => {
    categoryFilterPanel.hidden = true;
    categoryFilterButton.setAttribute("aria-expanded", "false");
    categoryManagerFeedback.hidden = true;
    renderCategoryManager();
    categoryManagerDialog.showModal();
    categoryManagerNameInput.focus();
  });
  document.querySelector("#close-category-manager").addEventListener("click", () => {
    categoryManagerDialog.close();
  });
  categoryManagerDialog.addEventListener("click", (event) => {
    if (event.target === categoryManagerDialog) {
      categoryManagerDialog.close();
    }
  });
  categoryManagerDialog.addEventListener("close", () => {
    manageCategoriesButton.focus();
  });
  categoryManagerNameInput.addEventListener("input", () => {
    validateCategoryName(categoryManagerNameInput);
    categoryManagerFeedback.hidden = true;
  });
  validateCategoryName(categoryManagerNameInput);
  categoryManagerForm.addEventListener("submit", (event) => {
    event.preventDefault();
    validateCategoryName(categoryManagerNameInput);
    if (!categoryManagerNameInput.reportValidity()) {
      return;
    }
    const category = createCategory(
      categoryManagerNameInput.value,
      categoryManagerFeedback
    );
    if (!category) {
      categoryManagerNameInput.focus();
      return;
    }
    categoryManagerNameInput.value = "";
    validateCategoryName(categoryManagerNameInput);
    categoryManagerNameInput.focus();
  });
  showInlineCategoryFormButton.addEventListener("click", () => {
    inlineCategoryForm.hidden = !inlineCategoryForm.hidden;
    showInlineCategoryFormButton.textContent = inlineCategoryForm.hidden
      ? "Criar categoria"
      : "Cancelar";
    inlineCategoryFeedback.hidden = true;
    if (!inlineCategoryForm.hidden) {
      inlineCategoryNameInput.focus();
    } else {
      inlineCategoryNameInput.value = "";
      inlineCategoryNameInput.setCustomValidity("");
    }
  });
  inlineCategoryNameInput.addEventListener("input", () => {
    inlineCategoryFeedback.hidden = true;
  });
  inlineCategoryNameInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      addInlineCategoryButton.click();
    }
  });
  inlineCategoryNameInput.setCustomValidity("");
  addInlineCategoryButton.addEventListener("click", () => {
    const category = createCategory(
      inlineCategoryNameInput.value,
      inlineCategoryFeedback
    );
    if (!category) {
      inlineCategoryNameInput.focus();
      return;
    }
    selectedEventCategoryIds.add(category.id);
    renderEventCategoryOptions();
    inlineCategoryNameInput.value = "";
    inlineCategoryNameInput.setCustomValidity("");
    inlineCategoryForm.hidden = true;
    showInlineCategoryFormButton.textContent = "Criar categoria";
  });
  eventForm.addEventListener("submit", (event) => {
    event.preventDefault();
    validateEventTitle();
    const title = eventTitleInput.value.trim();
    if (!title) {
      eventTitleInput.focus();
      eventTitleInput.reportValidity();
      return;
    }
    if (editingEventId) {
      const eventIndex = events.findIndex((savedEvent) => savedEvent.id === editingEventId);
      if (eventIndex === -1) {
        status.hidden = false;
        status.textContent = "Não foi possível encontrar este evento para editar.";
        return;
      }
      events[eventIndex] = {
        ...events[eventIndex],
        title,
        time: eventTimeInput.value,
        color: eventColorInput.value,
        notes: eventNotesInput.value.trim(),
        categoryIds: Array.from(selectedEventCategoryIds)
      };
    } else {
      events.push({
        id: createId(),
        date: selectedDate,
        title,
        time: eventTimeInput.value,
        color: eventColorInput.value,
        notes: eventNotesInput.value.trim(),
        categoryIds: Array.from(selectedEventCategoryIds)
      });
    }
    saveEvents();
    editingEventId = null;
    selectedEventCategoryIds.clear();
    eventForm.reset();
    inlineCategoryForm.hidden = true;
    inlineCategoryNameInput.setCustomValidity("");
    showInlineCategoryFormButton.textContent = "Criar categoria";
    syncColorPresetSelection();
    renderEventCategoryOptions();
    eventForm.hidden = true;
    eventList.hidden = false;
    document.querySelector("#show-event-form").hidden = false;
    renderEvents();
    renderCategoryFilter();
    renderEventCategoryOptions();
    renderCategoryManager();
    renderCurrentView();
  });

  if (requestedView === "month" && requestedDeadlineDate) {
    const targetDate = parseDate(requestedDeadlineDate);
    if (!Number.isNaN(targetDate.getTime())) {
      calendarView = "month";
      displayedWeekStart = getWeekStart(targetDate);
      displayedMonth = new Date(
        targetDate.getFullYear(),
        targetDate.getMonth(),
        1
      );
      renderCategoryFilter();
      renderCurrentView();
      requestAnimationFrame(() => openDate(targetDate));
    } else {
      renderCategoryFilter();
      renderCurrentView();
    }
  } else {
    renderCategoryFilter();
    renderCurrentView();
  }

  hydrateAcademicCalendar();
})();
