(() => {
  const databaseName = "queroestudar.library";
  const databaseVersion = 1;
  const disciplineStorageKey = "queroestudar.disciplines";
  const libraryNotificationsKey = "queroestudar.library-notifications";
  const maxFileSize = 20 * 1024 * 1024;
  const maxLibrarySize = 100 * 1024 * 1024;
  const pdfPreviewMaxHeight = 156;

  if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = "../../assets/pdfjs/pdf.worker.min.js";
  }

  const grid = document.querySelector("#library-grid");
  const searchInput = document.querySelector("#library-search");
  const filtersContainer = document.querySelector("#library-filters");
  const hint = document.querySelector("#library-hint");
  const countLabel = document.querySelector("#library-count");
  const emptyBox = document.querySelector("#library-empty");
  const emptyTitle = document.querySelector("#library-empty-title");
  const emptyText = document.querySelector("#library-empty-text");
  const storageLabel = document.querySelector("#library-storage-label");
  const storageProgress = document.querySelector("#library-storage-progress");
  const statusMessage = document.querySelector("#library-status");
  const uploadButton = document.querySelector("#upload-material");
  const emptyUploadButton = document.querySelector("#library-empty-upload");

  const uploadDialog = document.querySelector("#upload-dialog");
  const uploadForm = document.querySelector("#upload-form");
  const fileInput = document.querySelector("#library-file");
  const titleInput = document.querySelector("#library-title");
  const disciplineSelect = document.querySelector("#library-discipline");
  const formFeedback = document.querySelector("#library-form-feedback");
  const saveButton = document.querySelector("#save-upload");

  const editDialog = document.querySelector("#edit-dialog");
  const editForm = document.querySelector("#edit-form");
  const editTitleInput = document.querySelector("#edit-library-title");
  const editDisciplineSelect = document.querySelector("#edit-library-discipline");
  const editFormFeedback = document.querySelector("#edit-form-feedback");
  const saveEditButton = document.querySelector("#save-edit");

  const materialDialog = document.querySelector("#material-dialog");
  const materialTitle = document.querySelector("#material-dialog-title");
  const materialDetails = document.querySelector("#material-dialog-details");
  const materialPreview = document.querySelector("#material-preview");
  const previewHelp = document.querySelector("#material-preview-help");
  const openMaterialLink = document.querySelector("#open-material-new-tab");
  const downloadLink = document.querySelector("#download-material");

  let databasePromise;
  let materials = [];
  let disciplines = loadDisciplines();
  let activeFilter = "all";
  let activeObjectUrl = null;
  let editingMaterialId = null;
  let suggestedTitle = "";

  function setStatus(message) {
    statusMessage.textContent = message;
    statusMessage.hidden = !message;
  }

  function formatSize(bytes) {
    if (!bytes) {
      return "0 KB";
    }
    if (bytes < 1024 * 1024) {
      return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }
    return `${(bytes / (1024 * 1024)).toLocaleString("pt-BR", {
      maximumFractionDigits: 1
    })} MB`;
  }

  function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return "";
    }
    return new Intl.DateTimeFormat("pt-BR", {
      day: "numeric",
      month: "short",
      year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric"
    }).format(date);
  }

  function fileExtension(name) {
    const dot = name.lastIndexOf(".");
    return dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
  }

  function loadDisciplines() {
    try {
      const saved = JSON.parse(localStorage.getItem(disciplineStorageKey) || "[]");
      if (!Array.isArray(saved)) {
        throw new Error("Formato de disciplinas inválido.");
      }
      return saved
        .filter((item) => item && typeof item.id === "string" && typeof item.name === "string")
        .map((item) => ({ id: item.id, name: item.name }))
        .sort((first, second) => first.name.localeCompare(second.name, "pt-BR"));
    } catch (error) {
      console.error("Erro ao carregar disciplinas:", error);
      setStatus("Não foi possível carregar as disciplinas cadastradas.");
      return [];
    }
  }

  function openDatabase() {
    if (!window.indexedDB) {
      return Promise.reject(new Error("Este navegador não oferece suporte ao armazenamento de arquivos."));
    }
    if (!databasePromise) {
      databasePromise = new Promise((resolve, reject) => {
        const request = window.indexedDB.open(databaseName, databaseVersion);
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
        request.onerror = () => reject(request.error || new Error("Não foi possível abrir o armazenamento."));
        request.onblocked = () => reject(new Error("O armazenamento está ocupado por outra aba. Feche outras abas e tente novamente."));
      });
    }
    return databasePromise;
  }

  async function getMaterials() {
    if (window.QueroEstudarApi) {
      const rows = await window.QueroEstudarApi.get("/api/materiais");
      return rows.map((item) => {
        const dataUrl = item.storage_key || "";
        const blob = dataUrl.startsWith("data:")
          ? dataURLtoBlob(dataUrl)
          : null;
        return {
          id: item.id,
          title: item.title,
          name: item.original_name,
          type: item.mime_type,
          size: Number(item.file_size),
          disciplineId: item.discipline_id,
          addedAt: item.added_at,
          blob
        };
      });
    }
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction("materials", "readonly");
      const request = transaction.objectStore("materials").getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Não foi possível ler os arquivos."));
      transaction.onerror = () => reject(transaction.error || new Error("Falha ao ler a biblioteca."));
    });
  }

  function dataURLtoBlob(dataUrl) {
    const parts = dataUrl.split(",");
    const mimeMatch = parts[0].match(/:(.*?);/);
    const binary = atob(parts[1]);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return new Blob([bytes], { type: mimeMatch ? mimeMatch[1] : "application/octet-stream" });
  }

  async function saveMaterial(material) {
    if (window.QueroEstudarApi) {
      const base64 = await blobToDataUrl(material.blob);
      return window.QueroEstudarApi.post("/api/materiais", {
        title: material.title,
        originalName: material.name,
        mimeType: material.type,
        fileSize: material.size,
        disciplineId: material.disciplineId,
        storageKey: base64
      });
    }
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction("materials", "readwrite");
      transaction.objectStore("materials").add(material);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error("Não foi possível salvar o arquivo."));
      transaction.onabort = () => reject(transaction.error || new Error("O armazenamento recusou o arquivo."));
    });
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error || new Error("Não foi possível codificar o arquivo."));
      reader.readAsDataURL(blob);
    });
  }

  async function updateMaterial(material) {
    if (window.QueroEstudarApi) {
      return window.QueroEstudarApi.put(`/api/materiais/${material.id}`, {
        title: material.title,
        disciplineId: material.disciplineId
      });
    }
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction("materials", "readwrite");
      transaction.objectStore("materials").put(material);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error("Não foi possível atualizar o material."));
      transaction.onabort = () => reject(transaction.error || new Error("A atualização do material foi cancelada."));
    });
  }

  async function removeMaterial(id) {
    if (window.QueroEstudarApi) {
      return window.QueroEstudarApi.delete(`/api/materiais/${id}`);
    }
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction("materials", "readwrite");
      transaction.objectStore("materials").delete(id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error("Não foi possível excluir o arquivo."));
      transaction.onabort = () => reject(transaction.error || new Error("A exclusão do arquivo foi cancelada."));
    });
  }

  function storeLibraryNotification(material) {
    try {
      const saved = JSON.parse(localStorage.getItem(libraryNotificationsKey) || "[]");
      if (!Array.isArray(saved)) {
        throw new Error("Formato de notificações inválido.");
      }
      const discipline = disciplines.find((item) => item.id === material.disciplineId);
      const notifications = saved.filter((item) => item && item.id !== material.id);
      notifications.push({
        id: material.id,
        title: material.title,
        discipline: discipline ? discipline.name : "",
        addedAt: material.addedAt
      });
      localStorage.setItem(libraryNotificationsKey, JSON.stringify(notifications.slice(-100)));
      window.dispatchEvent(new CustomEvent("library-material-added"));
      return true;
    } catch (error) {
      console.error("Erro ao registrar notificação da biblioteca:", error);
      return false;
    }
  }

  function populateDisciplines() {
    const emptyOption = () => new Option("Sem disciplina", "");
    disciplineSelect.replaceChildren(emptyOption());
    editDisciplineSelect.replaceChildren(emptyOption());
    disciplines.forEach((discipline) => {
      disciplineSelect.add(new Option(discipline.name, discipline.id));
      editDisciplineSelect.add(new Option(discipline.name, discipline.id));
    });
  }

  function createIcon(path) {
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("fill", "none");
    icon.setAttribute("aria-hidden", "true");
    const shape = document.createElementNS("http://www.w3.org/2000/svg", "path");
    shape.setAttribute("d", path);
    shape.setAttribute("stroke", "currentColor");
    shape.setAttribute("stroke-width", "1.7");
    shape.setAttribute("stroke-linecap", "round");
    shape.setAttribute("stroke-linejoin", "round");
    icon.append(shape);
    return icon;
  }

  function makeAction(label, action, iconPath, extraClass) {
    const button = document.createElement("button");
    button.className = `library-card-action${extraClass ? ` ${extraClass}` : ""}`;
    button.type = "button";
    button.dataset.action = action;
    button.setAttribute("aria-label", label);
    button.title = label;
    button.append(createIcon(iconPath));
    return button;
  }

  function renderFilters() {
    if (activeFilter !== "all" && activeFilter !== "none" && !disciplines.some((item) => item.id === activeFilter)) {
      activeFilter = "all";
    }

    const withoutDiscipline = materials.filter((material) =>
      !disciplines.some((item) => item.id === material.disciplineId)
    ).length;
    const items = [{ id: "all", name: "Todas", count: materials.length }];
    disciplines.forEach((discipline) => {
      items.push({
        id: discipline.id,
        name: discipline.name,
        count: materials.filter((material) => material.disciplineId === discipline.id).length
      });
    });
    if (withoutDiscipline > 0 && disciplines.length > 0) {
      items.push({ id: "none", name: "Sem disciplina", count: withoutDiscipline });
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

  let pdfPreviewObserver = null;

  async function renderPdfPreview(material, canvas) {
    let loadingTask;
    let pdfDocument;
    try {
      if (!window.pdfjsLib) {
        throw new Error("O renderizador PDF não foi carregado.");
      }
      const data = new Uint8Array(await material.blob.arrayBuffer());
      if (!canvas.isConnected) {
        return;
      }
      loadingTask = window.pdfjsLib.getDocument({
        data,
        disableWorker: true,
        isEvalSupported: false,
        useSystemFonts: true
      });
      pdfDocument = await loadingTask.promise;
      const page = await pdfDocument.getPage(1);
      if (!canvas.isConnected) {
        return;
      }
      const baseViewport = page.getViewport({ scale: 1 });
      const availableWidth = Math.max(100, canvas.parentElement.clientWidth - 24);
      const scale = Math.min(availableWidth / baseViewport.width, pdfPreviewMaxHeight / baseViewport.height);
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale: scale * pixelRatio });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      canvas.style.width = `${viewport.width / pixelRatio}px`;
      canvas.style.height = `${viewport.height / pixelRatio}px`;
      const context = canvas.getContext("2d", { alpha: false });
      await page.render({ canvasContext: context, viewport }).promise;
      if (canvas.isConnected) {
        canvas.hidden = false;
        canvas.parentElement.querySelector(".library-card-document-sheet").hidden = true;
      }
    } catch (error) {
      console.error(`Erro ao gerar a prévia de “${material.title}”:`, error);
      if (canvas.isConnected) {
        canvas.parentElement.querySelector(".library-card-preview-caption").textContent =
          "Prévia indisponível · Clique para abrir";
      }
    } finally {
      try {
        if (pdfDocument) {
          await pdfDocument.destroy();
        } else if (loadingTask) {
          await loadingTask.destroy();
        }
      } catch (error) {
        console.warn("Não foi possível liberar os recursos da prévia PDF:", error);
      }
    }
  }

  function observePdfPreview(material, preview) {
    if (!("IntersectionObserver" in window)) {
      renderPdfPreview(material, preview.querySelector(".library-card-pdf-preview"));
      return;
    }
    if (!pdfPreviewObserver) {
      pdfPreviewObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            observer.unobserve(entry.target);
            const materialId = entry.target.closest("[data-material-id]").dataset.materialId;
            const previewMaterial = materials.find((item) => item.id === materialId);
            if (previewMaterial) {
              renderPdfPreview(previewMaterial, entry.target.querySelector(".library-card-pdf-preview"));
            }
          }
        });
      }, { rootMargin: "100px" });
    }
    preview.dataset.materialId = material.id;
    pdfPreviewObserver.observe(preview);
  }

  function createCard(material) {
    const discipline = disciplines.find((item) => item.id === material.disciplineId);
    const extension = fileExtension(material.name);
    const card = document.createElement("article");
    card.className = "library-card";
    card.dataset.materialId = material.id;

    const preview = document.createElement("div");
    preview.className = "library-card-preview";
    preview.dataset.action = "open";
    preview.tabIndex = 0;
    preview.setAttribute("role", "button");
    preview.setAttribute("aria-label", `Visualizar material: ${material.title}`);
    preview.classList.add(`library-card-preview--${extension}`);
    const sheet = document.createElement("div");
    sheet.className = "library-card-document-sheet";
    const badge = document.createElement("span");
    badge.className = `library-file-badge library-file-badge--${extension}`;
    badge.textContent = extension.toUpperCase();
    const sheetTitle = document.createElement("span");
    sheetTitle.className = "library-card-preview-title";
    sheetTitle.textContent = material.title;
    const lines = document.createElement("span");
    lines.className = "library-card-preview-lines";
    lines.setAttribute("aria-hidden", "true");
    sheet.append(badge, sheetTitle, lines);
    const caption = document.createElement("span");
    caption.className = "library-card-preview-caption";
    caption.textContent = `${extension.toUpperCase()} · Clique para visualizar`;
    if (extension === "pdf") {
      const canvas = document.createElement("canvas");
      canvas.className = "library-card-pdf-preview";
      canvas.hidden = true;
      canvas.setAttribute("aria-hidden", "true");
      preview.append(canvas, sheet, caption);
    } else {
      preview.append(sheet, caption);
    }

    const content = document.createElement("div");
    content.className = "library-card-content";
    const title = document.createElement("h2");
    title.textContent = material.title;
    title.title = material.title;
    const fileName = document.createElement("p");
    fileName.className = "library-card-filename";
    fileName.textContent = material.name;
    const metadata = document.createElement("p");
    metadata.className = "library-card-metadata";
    metadata.textContent = `${discipline ? discipline.name : "Sem disciplina"} · ${formatSize(material.size)}`;
    content.append(title, fileName, metadata);

    const footer = document.createElement("div");
    footer.className = "library-card-footer";
    const date = document.createElement("time");
    date.dateTime = material.addedAt;
    date.textContent = `Adicionado em ${formatDate(material.addedAt)}`;

    const menuWrap = document.createElement("div");
    menuWrap.className = "library-card-menu-wrap";
    const menuButton = makeAction("Mais opções", "menu", "M12 5v.01M12 12v.01M12 19v.01");
    menuButton.setAttribute("aria-haspopup", "menu");
    menuButton.setAttribute("aria-expanded", "false");
    const menu = document.createElement("div");
    menu.className = "library-card-menu";
    menu.hidden = true;
    menu.setAttribute("role", "menu");
    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.dataset.action = "edit";
    editButton.setAttribute("role", "menuitem");
    editButton.textContent = "Editar";
    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.dataset.action = "delete";
    deleteButton.setAttribute("role", "menuitem");
    deleteButton.textContent = "Excluir";
    menu.append(editButton, deleteButton);
    menuWrap.append(menuButton, menu);
    footer.append(date, menuWrap);
    card.append(preview, content, footer);
    return card;
  }

  function render() {
    const query = searchInput.value.trim().toLocaleLowerCase("pt-BR");
    renderFilters();
    hint.hidden = disciplines.length > 0;
    const visibleMaterials = materials
      .filter((material) => {
        const discipline = disciplines.find((item) => item.id === material.disciplineId);
        const matchesQuery = !query ||
          material.title.toLocaleLowerCase("pt-BR").includes(query) ||
          material.name.toLocaleLowerCase("pt-BR").includes(query) ||
          (discipline && discipline.name.toLocaleLowerCase("pt-BR").includes(query));
        const matchesDiscipline = activeFilter === "all" ||
          (activeFilter === "none"
            ? !discipline
            : material.disciplineId === activeFilter);
        return matchesQuery && matchesDiscipline;
      })
      .sort((first, second) => second.addedAt.localeCompare(first.addedAt));

    if (pdfPreviewObserver) {
      pdfPreviewObserver.disconnect();
    }
    grid.replaceChildren(...visibleMaterials.map(createCard));
    visibleMaterials.forEach((material, index) => {
      if (fileExtension(material.name) === "pdf") {
        observePdfPreview(material, grid.children[index].querySelector(".library-card-preview"));
      }
    });

    const totalSize = materials.reduce((sum, material) => sum + material.size, 0);
    const usagePercent = Math.min(100, (totalSize / maxLibrarySize) * 100);
    storageLabel.textContent = `${formatSize(totalSize)} de ${formatSize(maxLibrarySize)} utilizados`;
    storageProgress.value = usagePercent;
    if (materials.length === 0) {
      countLabel.textContent = "";
    } else if (visibleMaterials.length === materials.length) {
      countLabel.textContent = `${materials.length} ${materials.length === 1 ? "material" : "materiais"}`;
    } else {
      countLabel.textContent = `Mostrando ${visibleMaterials.length} de ${materials.length} ${materials.length === 1 ? "material" : "materiais"}`;
    }
    emptyBox.hidden = visibleMaterials.length > 0;
    if (!materials.length) {
      emptyTitle.textContent = "Sua biblioteca está vazia";
      emptyText.textContent = "Adicione um PDF ou uma apresentação para acessar seus materiais por aqui.";
    } else {
      emptyTitle.textContent = "Nenhum material encontrado";
      emptyText.textContent = "Tente mudar a busca ou o filtro de disciplina.";
    }
  }

  async function refreshMaterials() {
    try {
      materials = await getMaterials();
      render();
      const requestedMaterialId = new URLSearchParams(window.location.search).get("material");
      if (requestedMaterialId) {
        const materialExists = materials.some((material) => material.id === requestedMaterialId);
        const url = new URL(window.location.href);
        url.searchParams.delete("material");
        window.history.replaceState(null, "", url);
        if (materialExists) {
          await openMaterial(requestedMaterialId);
        } else {
          setStatus("O arquivo desta notificação não está mais na biblioteca.");
        }
      }
    } catch (error) {
      storageLabel.textContent = "Armazenamento indisponível";
      storageProgress.value = 0;
      countLabel.textContent = "";
      grid.replaceChildren();
      emptyTitle.textContent = "Biblioteca indisponível";
      emptyText.textContent = "Não foi possível acessar o armazenamento do navegador. Verifique as permissões e atualize a página.";
      emptyUploadButton.hidden = true;
      emptyBox.hidden = false;
      setStatus("Não foi possível carregar a biblioteca. Verifique se o armazenamento do navegador está disponível.");
      console.error("Erro ao carregar biblioteca:", error);
    }
  }

  function showFormFeedback(message) {
    formFeedback.textContent = message;
    formFeedback.hidden = !message;
  }

  function showEditFeedback(message) {
    editFormFeedback.textContent = message;
    editFormFeedback.hidden = !message;
  }

  function openEditDialog(materialId) {
    const material = materials.find((item) => item.id === materialId);
    if (!material) {
      return;
    }
    editingMaterialId = material.id;
    populateDisciplines();
    editTitleInput.value = material.title;
    editDisciplineSelect.value = disciplines.some((item) => item.id === material.disciplineId)
      ? material.disciplineId
      : "";
    showEditFeedback("");
    editDialog.showModal();
    editTitleInput.focus();
  }

  async function handleEdit(event) {
    event.preventDefault();
    showEditFeedback("");
    const material = materials.find((item) => item.id === editingMaterialId);
    const title = editTitleInput.value.trim();
    if (!material) {
      showEditFeedback("Não foi possível encontrar este material. Feche e tente novamente.");
      return;
    }
    if (!title) {
      showEditFeedback("Informe um nome para o material.");
      editTitleInput.focus();
      return;
    }

    saveEditButton.disabled = true;
    saveEditButton.textContent = "Salvando…";
    const updatedMaterial = {
      ...material,
      title,
      disciplineId: editDisciplineSelect.value || null
    };
    try {
      await updateMaterial(updatedMaterial);
      materials = materials.map((item) => item.id === updatedMaterial.id ? updatedMaterial : item);
      render();
      editDialog.close();
      setStatus(`“${title}” foi atualizado.`);
    } catch (error) {
      console.error("Erro ao atualizar material:", error);
      showEditFeedback("Não foi possível salvar as alterações. Tente novamente.");
    } finally {
      saveEditButton.disabled = false;
      saveEditButton.textContent = "Salvar alterações";
    }
  }

  function closeMenus() {
    grid.querySelectorAll(".library-card-menu:not([hidden])").forEach((menu) => {
      menu.hidden = true;
      menu.previousElementSibling.setAttribute("aria-expanded", "false");
    });
  }

  function openUploadDialog() {
    uploadForm.reset();
    showFormFeedback("");
    suggestedTitle = "";
    populateDisciplines();
    uploadDialog.showModal();
    fileInput.focus();
  }

  async function handleUpload(event) {
    event.preventDefault();
    showFormFeedback("");
    const file = fileInput.files && fileInput.files[0];
    const title = titleInput.value.trim();

    if (!file) {
      showFormFeedback("Selecione um arquivo PDF ou PPTX.");
      fileInput.focus();
      return;
    }
    if (!["pdf", "pptx"].includes(fileExtension(file.name))) {
      showFormFeedback("Formato de arquivo inválido. Escolha um PDF ou PPTX.");
      fileInput.focus();
      return;
    }
    if (file.size > maxFileSize) {
      showFormFeedback("Este arquivo excede o limite de 20 MB.");
      fileInput.focus();
      return;
    }
    if (!file.size) {
      showFormFeedback("O arquivo está vazio. Escolha outro material.");
      fileInput.focus();
      return;
    }
    if (!title) {
      showFormFeedback("Informe um nome para o material.");
      titleInput.focus();
      return;
    }
    const currentSize = materials.reduce((sum, material) => sum + material.size, 0);
    if (currentSize + file.size > maxLibrarySize) {
      showFormFeedback("Não há espaço suficiente. Exclua materiais ou escolha um arquivo menor.");
      return;
    }

    saveButton.disabled = true;
    saveButton.textContent = "Adicionando…";
    const material = {
      id: window.crypto && typeof window.crypto.randomUUID === "function"
        ? window.crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      title,
      name: file.name,
      type: file.type,
      size: file.size,
      disciplineId: disciplineSelect.value || null,
      addedAt: new Date().toISOString(),
      blob: file
    };

    try {
      material.blob = new Blob([await file.arrayBuffer()], { type: file.type });
      await saveMaterial(material);
      materials.push(material);
      render();
      uploadDialog.close();
      const notificationSaved = storeLibraryNotification(material);
      setStatus(notificationSaved
        ? `“${title}” foi adicionado à biblioteca e às notificações.`
        : `“${title}” foi adicionado, mas não foi possível registrar a notificação.`);
    } catch (error) {
      console.error("Erro ao salvar material:", error);
      showFormFeedback("Não foi possível ler ou armazenar o arquivo. Verifique as permissões e o espaço disponível no navegador.");
    } finally {
      saveButton.disabled = false;
      saveButton.textContent = "Adicionar à biblioteca";
    }
  }

  async function openMaterial(materialId) {
    const material = materials.find((item) => item.id === materialId);
    if (!material) {
      return;
    }
    materialTitle.textContent = material.title;
    const discipline = disciplines.find((item) => item.id === material.disciplineId);
    materialDetails.textContent = `${discipline ? discipline.name : "Sem disciplina"} · ${formatSize(material.size)} · ${material.name}`;
    materialPreview.replaceChildren();
    if (activeObjectUrl) {
      URL.revokeObjectURL(activeObjectUrl);
      activeObjectUrl = null;
    }
    activeObjectUrl = URL.createObjectURL(material.blob);
    const isPdf = fileExtension(material.name) === "pdf";
    openMaterialLink.href = activeObjectUrl;
    openMaterialLink.hidden = !isPdf;
    previewHelp.hidden = !isPdf;
    downloadLink.href = activeObjectUrl;
    downloadLink.download = material.name;

    if (isPdf) {
      const viewer = document.createElement("object");
      viewer.className = "library-pdf-object";
      viewer.type = "application/pdf";
      viewer.setAttribute("aria-label", `Visualização de ${material.title}`);
      viewer.data = activeObjectUrl;
      materialPreview.append(viewer);
    } else {
      const message = document.createElement("div");
      message.className = "library-preview-message";
      const heading = document.createElement("h3");
      heading.textContent = "Apresentação pronta para abrir";
      const description = document.createElement("p");
      description.textContent = "A visualização de arquivos PPTX depende de um aplicativo compatível. Baixe o material para abri-lo.";
      message.append(heading, description);
      materialPreview.append(message);
    }
    materialDialog.showModal();
  }

  uploadButton.addEventListener("click", openUploadDialog);
  emptyUploadButton.addEventListener("click", openUploadDialog);
  document.querySelector("#close-upload-dialog").addEventListener("click", () => uploadDialog.close());
  document.querySelector("#cancel-upload").addEventListener("click", () => uploadDialog.close());
  uploadForm.addEventListener("submit", handleUpload);
  document.querySelector("#close-edit-dialog").addEventListener("click", () => editDialog.close());
  document.querySelector("#cancel-edit").addEventListener("click", () => editDialog.close());
  editForm.addEventListener("submit", handleEdit);
  fileInput.addEventListener("change", () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) {
      return;
    }
    const baseName = file.name.replace(/\.[^.]+$/, "");
    if (!titleInput.value || titleInput.value === suggestedTitle) {
      titleInput.value = baseName;
      suggestedTitle = baseName;
    }
    showFormFeedback("");
  });
  searchInput.addEventListener("input", render);

  grid.addEventListener("click", async (event) => {
    const actionButton = event.target.closest("[data-action]");
    const card = event.target.closest("[data-material-id]");
    if (!actionButton || !card) {
      return;
    }
    const materialId = card.dataset.materialId;
    if (actionButton.dataset.action === "menu") {
      const menu = actionButton.nextElementSibling;
      const shouldOpen = menu.hidden;
      closeMenus();
      menu.hidden = !shouldOpen;
      actionButton.setAttribute("aria-expanded", String(shouldOpen));
    } else if (actionButton.dataset.action === "open") {
      closeMenus();
      await openMaterial(materialId);
    } else if (actionButton.dataset.action === "edit") {
      closeMenus();
      openEditDialog(materialId);
    } else if (actionButton.dataset.action === "delete") {
      closeMenus();
      const material = materials.find((item) => item.id === materialId);
      if (!material || !window.confirm(`Excluir “${material.title}” da biblioteca?`)) {
        return;
      }
      try {
        await removeMaterial(materialId);
        materials = materials.filter((item) => item.id !== materialId);
        render();
        setStatus(`“${material.title}” foi removido da biblioteca.`);
      } catch (error) {
        console.error("Erro ao excluir material:", error);
        setStatus("Não foi possível excluir o material. Tente novamente.");
      }
    }
  });

  grid.addEventListener("keydown", (event) => {
    const preview = event.target.closest(".library-card-preview");
    if (preview && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      openMaterial(preview.closest("[data-material-id]").dataset.materialId);
    }
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".library-card-menu-wrap")) {
      closeMenus();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      const openMenu = grid.querySelector(".library-card-menu:not([hidden])");
      if (openMenu) {
        const trigger = openMenu.previousElementSibling;
        closeMenus();
        trigger.focus();
      }
    }
  });

  document.querySelector("#close-material-dialog").addEventListener("click", () => materialDialog.close());
  materialDialog.addEventListener("close", () => {
    materialPreview.replaceChildren();
  });
  window.addEventListener("pagehide", () => {
    if (activeObjectUrl) {
      URL.revokeObjectURL(activeObjectUrl);
      activeObjectUrl = null;
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key === disciplineStorageKey) {
      disciplines = loadDisciplines();
      populateDisciplines();
      render();
    }
  });

  populateDisciplines();
  refreshMaterials();
})();
