(() => {
  if (window.location.pathname.includes("/app/pages/") &&
      !sessionStorage.getItem("queroestudar.token")) {
    window.location.href = "../../login.html";
    return;
  }
  const sidebarPreferenceKey = "queroestudar.sidebar-collapsed";
  const mobileViewport = window.matchMedia("(max-width: 700px)");

  if (!mobileViewport.matches && localStorage.getItem(sidebarPreferenceKey) === "true") {
    document.documentElement.classList.add("sidebar-collapsed");
  }

  document.addEventListener("DOMContentLoaded", () => {
    const appSidebar = document.querySelector("#app-sidebar");
    const sidebarToggles = Array.from(document.querySelectorAll("[data-sidebar-toggle]"));
    const mobileToggle = document.querySelector(".sidebar-toggle--mobile");
    const sidebarBackdrop = document.querySelector(".sidebar-backdrop");
    const startsCollapsed = document.documentElement.classList.contains("sidebar-collapsed");
    const notificationsKey = "queroestudar.read-notifications";
    const libraryNotificationsKey = "queroestudar.library-notifications";
    const classSchedulesKey = "queroestudar.class-schedules";
    const disciplinesKey = "queroestudar.disciplines";

    document.documentElement.classList.remove("sidebar-collapsed");

    if (!appSidebar || sidebarToggles.length === 0 || !mobileToggle || !sidebarBackdrop) {
      return;
    }

    const calendarEventsKey = "queroestudar.calendar-events";

    const parseCalendarDate = (dateKey) => {
      const [year, month, day] = dateKey.split("-").map(Number);
      return new Date(year, month - 1, day);
    };

    let notifications = [];
    let deadlineNotifications = [];

    const buildDeadlineNotifications = () => {
      let events = [];
      try {
        const storedEvents = JSON.parse(localStorage.getItem(calendarEventsKey) || "[]");
        events = Array.isArray(storedEvents) ? storedEvents : [];
      } catch {
        events = [];
      }

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const lastDay = new Date(today);
      lastDay.setDate(lastDay.getDate() + 7);

      const eventsByDate = new Map();
      events.forEach((event) => {
        if (!event || typeof event.id !== "string" ||
            typeof event.date !== "string" || typeof event.title !== "string") {
          return;
        }
        const eventDate = parseCalendarDate(event.date);
        if (Number.isNaN(eventDate.getTime()) || eventDate < today || eventDate > lastDay) {
          return;
        }
        if (!eventsByDate.has(event.date)) {
          eventsByDate.set(event.date, []);
        }
        eventsByDate.get(event.date).push(event);
      });

      deadlineNotifications = Array.from(eventsByDate.entries())
        .sort(([firstDate], [secondDate]) => firstDate.localeCompare(secondDate))
        .map(([dateKey, dayEvents]) => {
          const eventDate = parseCalendarDate(dateKey);
          const dayDifference = Math.round((eventDate - today) / 86400000);
          const formattedDate = new Intl.DateTimeFormat("pt-BR", {
            weekday: "long",
            day: "numeric",
            month: "long"
          }).format(eventDate);
          const eventCount = dayEvents.length;
          const eventNames = dayEvents
            .sort((first, second) => (first.time || "").localeCompare(second.time || ""))
            .map((event) => event.time ? `${event.title} - ${event.time}` : event.title);

          return {
            id: `deadline-${dateKey}`,
            dateKey,
            title: dayDifference === 0
              ? (eventCount === 1 ? "Prazo para hoje" : `${eventCount} prazos para hoje`)
              : dayDifference === 1
                ? (eventCount === 1 ? "Prazo amanhã" : `${eventCount} prazos amanhã`)
                : (eventCount === 1
                  ? "Prazo próximo"
                  : `${eventCount} prazos em ${formattedDate}`),
            text: eventCount <= 3
              ? eventNames.join(", ")
              : `${eventNames.slice(0, 3).join(", ")} +${eventCount - 3} outros`,
            time: dayDifference === 0
              ? "Hoje"
              : dayDifference === 1
                ? "Amanhã"
                : formattedDate.charAt(0).toLocaleUpperCase("pt-BR") + formattedDate.slice(1)
          };
        });
    };

    const buildClassNotifications = () => {
      let schedules = [];
      let disciplines = [];
      try {
        const savedSchedules = JSON.parse(localStorage.getItem(classSchedulesKey) || "[]");
        const savedDisciplines = JSON.parse(localStorage.getItem(disciplinesKey) || "[]");
        if (!Array.isArray(savedSchedules) || !Array.isArray(savedDisciplines)) {
          throw new Error("Os horários ou as disciplinas salvos estão em um formato inválido.");
        }
        schedules = savedSchedules;
        disciplines = savedDisciplines;
      } catch (error) {
        console.error("Erro ao carregar lembretes de aula:", error);
        return [];
      }

      const disciplinesById = new Map(disciplines
        .filter((discipline) =>
          discipline &&
          typeof discipline.id === "string" &&
          typeof discipline.name === "string"
        )
        .map((discipline) => [discipline.id, discipline]));
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      const upcomingClasses = [];
      const isValidTime = (time) =>
        /^\d{2}:\d{2}$/.test(time) &&
        Number(time.slice(0, 2)) < 24 &&
        Number(time.slice(3)) < 60;

      for (let dayOffset = 0; dayOffset < 7; dayOffset += 1) {
        const classDate = new Date(today);
        classDate.setDate(today.getDate() + dayOffset);
        const dateKey = `${classDate.getFullYear()}-${String(classDate.getMonth() + 1).padStart(2, "0")}-${String(classDate.getDate()).padStart(2, "0")}`;
        const todaysSchedules = schedules
          .filter((schedule) =>
            schedule &&
            typeof schedule.id === "string" &&
            typeof schedule.disciplineId === "string" &&
            schedule.day === classDate.getDay() &&
            typeof schedule.start === "string" &&
            isValidTime(schedule.start) &&
            typeof schedule.end === "string" &&
            isValidTime(schedule.end) &&
            disciplinesById.has(schedule.disciplineId) &&
            (dayOffset > 0 || schedule.start >= currentTime)
          )
          .sort((first, second) => first.start.localeCompare(second.start));

        todaysSchedules.forEach((schedule) => {
          const discipline = disciplinesById.get(schedule.disciplineId);
          const dateText = new Intl.DateTimeFormat("pt-BR", {
            weekday: "long",
            day: "numeric",
            month: "long"
          }).format(classDate);
          const dayLabel = dayOffset === 0
            ? "Hoje"
            : dayOffset === 1
              ? "Amanhã"
              : dateText.charAt(0).toLocaleUpperCase("pt-BR") + dateText.slice(1);
          upcomingClasses.push({
            id: `class-${schedule.id}-${dateKey}`,
            title: dayOffset === 0 ? "Aula hoje" : dayOffset === 1 ? "Aula amanhã" : "Próxima aula",
            text: `${discipline.name} · ${schedule.start}–${schedule.end}`,
            time: `${dayLabel} · ${schedule.start}`,
            href: "horarios.html",
            destination: "Abrir nos horários"
          });
        });
      }
      return upcomingClasses;
    };

    buildDeadlineNotifications();

    const buildLibraryNotifications = () => {
      let savedNotifications = [];
      try {
        const saved = JSON.parse(localStorage.getItem(libraryNotificationsKey) || "[]");
        savedNotifications = Array.isArray(saved) ? saved : [];
      } catch {
        savedNotifications = [];
      }

      return savedNotifications
        .filter((item) =>
          item &&
          typeof item.id === "string" &&
          typeof item.title === "string" &&
          typeof item.addedAt === "string"
        )
        .map((item) => {
          const date = new Date(item.addedAt);
          return {
            id: `library-${item.id}`,
            title: "Arquivo adicionado à biblioteca",
            text: item.discipline ? `${item.title} · ${item.discipline}` : item.title,
            time: Number.isNaN(date.getTime())
              ? "Adicionado recentemente"
              : new Intl.DateTimeFormat("pt-BR", {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit"
              }).format(date),
            href: `biblioteca.html?material=${encodeURIComponent(item.id)}`,
            destination: "Abrir na biblioteca"
          };
        })
        .reverse();
    };

    let classNotifications = buildClassNotifications();
    notifications = [...deadlineNotifications, ...classNotifications, ...buildLibraryNotifications()];

    let readNotifications = [];
    try {
      readNotifications = JSON.parse(localStorage.getItem(notificationsKey) || "[]");
    } catch {
      readNotifications = [];
    }

    const sidebarFooter = appSidebar.querySelector(".sidebar-footer");
    if (sidebarFooter) {
      const notificationArea = document.createElement("div");
      notificationArea.className = "notification-area";
      notificationArea.innerHTML = `
        <button class="notification-trigger" type="button" aria-label="Abrir notificações" aria-expanded="false" title="Notificações">
          <span class="notification-bell" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path d="M18 8.75a6 6 0 0 0-12 0c0 7-3 7-3 8.75h18c0-1.75-3-1.75-3-8.75Z" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M9.5 20h5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
            </svg>
            <span class="notification-badge"></span>
          </span>
          <span class="notification-label">Notificações</span>
        </button>
        <section class="notification-panel" aria-label="Notificações" hidden>
          <div class="notification-panel-header">
            <h2>Notificações</h2>
            <button class="notification-read-all" type="button">Marcar todas como lidas</button>
          </div>
          <div class="notification-list"></div>
        </section>
      `;
      sidebarFooter.before(notificationArea);

      const trigger = notificationArea.querySelector(".notification-trigger");
      const panel = notificationArea.querySelector(".notification-panel");
      const badge = notificationArea.querySelector(".notification-badge");
      const list = notificationArea.querySelector(".notification-list");
      const readAllButton = notificationArea.querySelector(".notification-read-all");

      const unreadNotifications = () =>
        notifications.filter((notification) => !readNotifications.includes(notification.id));

      const positionPanel = () => {
        const rect = trigger.getBoundingClientRect();
        const sidebarRect = appSidebar.getBoundingClientRect();
        if (mobileViewport.matches) {
          panel.style.left = "12px";
          panel.style.right = "12px";
          panel.style.bottom = "76px";
        } else {
          panel.style.left = `${sidebarRect.right + 10}px`;
          panel.style.right = "auto";
          panel.style.bottom = `${Math.max(12, window.innerHeight - rect.bottom)}px`;
        }
      };

      const renderNotifications = () => {
        const unread = unreadNotifications();
        badge.textContent = unread.length > 99 ? "99+" : String(unread.length);
        badge.hidden = unread.length === 0;
        trigger.setAttribute(
          "aria-label",
          unread.length
            ? `Abrir notificações, ${unread.length} não lidas`
            : "Abrir notificações"
        );
        readAllButton.disabled = unread.length === 0;

        list.replaceChildren();
        if (notifications.length === 0) {
          const empty = document.createElement("p");
          empty.className = "notification-empty";
          empty.textContent = "Nenhuma notificação no momento.";
          list.appendChild(empty);
        }
        notifications.forEach((notification) => {
          const isUnread = !readNotifications.includes(notification.id);
          const item = document.createElement("article");
          item.className = `notification-item${isUnread ? " notification-item--unread" : ""}`;
          item.tabIndex = 0;
          item.setAttribute("role", "link");
          item.setAttribute(
            "aria-label",
            `${notification.title}${notification.text ? `: ${notification.text}` : ""}. ${notification.destination || "Abrir no calendário"}`
          );
          const status = document.createElement("span");
          status.className = "notification-status";
          status.setAttribute("aria-hidden", "true");
          const copy = document.createElement("div");
          copy.className = "notification-copy";
          const heading = document.createElement("h3");
          heading.textContent = notification.title;
          const description = document.createElement("p");
          description.textContent = notification.text;
          const time = document.createElement("time");
          time.textContent = notification.time;
          copy.append(heading, description, time);
          item.append(status, copy);

          const openNotification = () => {
            if (!readNotifications.includes(notification.id)) {
              readNotifications.push(notification.id);
              localStorage.setItem(notificationsKey, JSON.stringify(readNotifications));
              renderNotifications();
            }
            if (notification.href) {
              window.location.href = notification.href;
              return;
            }
            window.location.href =
              `calendario.html?view=month&date=${encodeURIComponent(notification.dateKey)}`;
          };

          item.addEventListener("click", openNotification);
          item.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              openNotification();
            }
          });
          list.appendChild(item);
        });
      };

      const closePanel = () => {
        panel.hidden = true;
        trigger.setAttribute("aria-expanded", "false");
      };

      const refreshNotifications = () => {
        buildDeadlineNotifications();
        classNotifications = buildClassNotifications();
        notifications = [...deadlineNotifications, ...classNotifications, ...buildLibraryNotifications()];
        renderNotifications();
      };

      trigger.addEventListener("click", () => {
        const willOpen = panel.hidden;
        panel.hidden = !willOpen;
        trigger.setAttribute("aria-expanded", String(willOpen));
        if (willOpen) {
          refreshNotifications();
          positionPanel();
          readAllButton.focus();
        }
      });

      readAllButton.addEventListener("click", () => {
        readNotifications = notifications.map((notification) => notification.id);
        localStorage.setItem(notificationsKey, JSON.stringify(readNotifications));
        renderNotifications();
      });

      document.addEventListener("click", (event) => {
        if (!panel.hidden && !notificationArea.contains(event.target)) {
          closePanel();
        }
      });

      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !panel.hidden) {
          closePanel();
          trigger.focus();
        }
      });

      window.addEventListener("resize", () => {
        if (!panel.hidden) {
          positionPanel();
        }
      });

      window.addEventListener("storage", (event) => {
        if (
          event.key === calendarEventsKey ||
          event.key === libraryNotificationsKey ||
          event.key === classSchedulesKey ||
          event.key === disciplinesKey
        ) {
          refreshNotifications();
        }
      });

      window.addEventListener("calendar-events-changed", refreshNotifications);
      window.addEventListener("library-material-added", refreshNotifications);
      window.addEventListener("schedule-reminders-changed", refreshNotifications);

      renderNotifications();
    }

    if (!mobileViewport.matches && startsCollapsed) {
      document.body.classList.add("sidebar-collapsed");
    }

    const syncToggleState = () => {
      const expanded = mobileViewport.matches
        ? document.body.classList.contains("sidebar-open")
        : !document.body.classList.contains("sidebar-collapsed");
      const label = mobileViewport.matches
        ? (expanded ? "Fechar menu" : "Abrir menu")
        : (expanded ? "Recolher menu" : "Expandir menu");

      sidebarToggles.forEach((toggle) => {
        toggle.setAttribute("aria-expanded", String(expanded));
        toggle.setAttribute("aria-label", label);
        toggle.setAttribute("title", label);
      });
    };

    const closeMobileMenu = (restoreFocus) => {
      document.body.classList.remove("sidebar-open");
      syncToggleState();

      if (restoreFocus) {
        mobileToggle.focus();
      }
    };

    sidebarToggles.forEach((toggle) => {
      toggle.addEventListener("click", () => {
        if (mobileViewport.matches) {
          const wasOpen = document.body.classList.contains("sidebar-open");
          document.body.classList.toggle("sidebar-open");

          if (wasOpen && toggle.classList.contains("sidebar-toggle--sidebar")) {
            mobileToggle.focus();
          }
        } else {
          document.body.classList.toggle("sidebar-collapsed");
          localStorage.setItem(
            sidebarPreferenceKey,
            String(document.body.classList.contains("sidebar-collapsed"))
          );
        }

        syncToggleState();
      });
    });

    sidebarBackdrop.addEventListener("click", () => closeMobileMenu(true));

    appSidebar.querySelectorAll(".app-nav a").forEach((link) => {
      link.addEventListener("click", () => {
        if (mobileViewport.matches) {
          closeMobileMenu(false);
        }
      });
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && document.body.classList.contains("sidebar-open")) {
        closeMobileMenu(true);
      }
    });

    mobileViewport.addEventListener("change", () => {
      document.body.classList.remove("sidebar-open", "sidebar-collapsed");

      if (!mobileViewport.matches && localStorage.getItem(sidebarPreferenceKey) === "true") {
        document.body.classList.add("sidebar-collapsed");
      }

      syncToggleState();
    });

    syncToggleState();
  });
})();
