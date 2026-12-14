(() => {
  const prefsKey = "queroestudar.notes-ink-prefs";
  const pageUnits = 1000; // largura lógica da página: os traços escalam com ela
  const palette = ["#f4efe8", "#e8c96b", "#ef7b6c", "#6fcf97", "#5aa9f0", "#b48cf2"];
  const sizeTable = {
    pen: [2, 3.5, 6],
    highlighter: [12, 18, 28],
    eraser: [8, 16, 28]
  };
  const highlighterAlpha = 0.4;
  const historyLimit = 100;
  const maxCanvasPixels = 16000000;
  const strokeTypes = ["pen", "highlighter"];
  const touchCapable = "ontouchstart" in window || navigator.maxTouchPoints > 0;

  /* ---------- dados ---------- */

  function sanitizeStrokes(list) {
    if (!Array.isArray(list)) {
      return [];
    }
    return list
      .filter((stroke) =>
        stroke &&
        strokeTypes.includes(stroke.t) &&
        typeof stroke.c === "string" && /^#[0-9a-f]{6}$/i.test(stroke.c) &&
        Number.isFinite(stroke.w) && stroke.w > 0 &&
        Array.isArray(stroke.p)
      )
      .map((stroke) => ({
        t: stroke.t,
        c: stroke.c.toLowerCase(),
        w: stroke.w,
        p: stroke.p
          .filter((point) => Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1]))
          .map((point) => [point[0], point[1]])
      }))
      .filter((stroke) => stroke.p.length > 0);
  }

  function loadPrefs() {
    const defaults = {
      pen: { color: palette[0], size: 1 },
      highlighter: { color: palette[1], size: 1 },
      eraser: { size: 1 },
      finger: true
    };
    try {
      const saved = JSON.parse(localStorage.getItem(prefsKey) || "{}");
      ["pen", "highlighter"].forEach((tool) => {
        if (saved[tool] && palette.includes(saved[tool].color)) {
          defaults[tool].color = saved[tool].color;
        }
        if (saved[tool] && [0, 1, 2].includes(saved[tool].size)) {
          defaults[tool].size = saved[tool].size;
        }
      });
      if (saved.eraser && [0, 1, 2].includes(saved.eraser.size)) {
        defaults.eraser.size = saved.eraser.size;
      }
      if (typeof saved.finger === "boolean") {
        defaults.finger = saved.finger;
      }
    } catch (error) {
      console.error("Erro ao carregar preferências da caneta:", error);
    }
    return defaults;
  }

  /* ---------- desenho ---------- */

  function paintStroke(ctx, stroke, scale, offsetX, offsetY, minWidth) {
    const points = stroke.p;
    const px = (index) => points[index][0] * scale + offsetX;
    const py = (index) => points[index][1] * scale + offsetY;
    const width = Math.max(stroke.w * scale, minWidth);

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = stroke.c;
    ctx.fillStyle = stroke.c;
    ctx.lineWidth = width;
    if (stroke.t === "highlighter") {
      ctx.globalAlpha = highlighterAlpha;
    }

    if (points.length === 1) {
      ctx.beginPath();
      ctx.arc(px(0), py(0), width / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(px(0), py(0));
      for (let index = 1; index < points.length - 1; index += 1) {
        const midX = (px(index) + px(index + 1)) / 2;
        const midY = (py(index) + py(index + 1)) / 2;
        ctx.quadraticCurveTo(px(index), py(index), midX, midY);
      }
      ctx.lineTo(px(points.length - 1), py(points.length - 1));
      ctx.stroke();
    }
    ctx.restore();
  }

  function strokeBounds(list) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    list.forEach((stroke) => {
      const pad = stroke.w / 2;
      stroke.p.forEach(([x, y]) => {
        minX = Math.min(minX, x - pad);
        minY = Math.min(minY, y - pad);
        maxX = Math.max(maxX, x + pad);
        maxY = Math.max(maxY, y + pad);
      });
    });
    return { minX, minY, maxX, maxY };
  }

  // Miniatura do desenho para os cartões da listagem.
  function drawThumbnail(canvas, list) {
    const width = 600;
    const height = 170;
    const padding = 14;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, width, height);
    if (!list.length) {
      return;
    }
    const bounds = strokeBounds(list);
    const boxWidth = Math.max(bounds.maxX - bounds.minX, 1);
    const boxHeight = Math.max(bounds.maxY - bounds.minY, 1);
    const scale = Math.min((width - padding * 2) / boxWidth, (height - padding * 2) / boxHeight, 1.2);
    const offsetX = (width - boxWidth * scale) / 2 - bounds.minX * scale;
    const offsetY = (height - boxHeight * scale) / 2 - bounds.minY * scale;
    list.forEach((stroke) => paintStroke(ctx, stroke, scale, offsetX, offsetY, 1.4));
  }

  function distanceToSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const lengthSquared = dx * dx + dy * dy;
    let t = lengthSquared === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / lengthSquared;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  function strokeHit(stroke, x, y, radius) {
    const reach = radius + stroke.w / 2;
    const points = stroke.p;
    if (points.length === 1) {
      return Math.hypot(points[0][0] - x, points[0][1] - y) <= reach;
    }
    for (let index = 0; index < points.length - 1; index += 1) {
      const a = points[index];
      const b = points[index + 1];
      if (distanceToSegment(x, y, a[0], a[1], b[0], b[1]) <= reach) {
        return true;
      }
    }
    return false;
  }

  /* ---------- editor ---------- */

  function create({ scroller, page, textarea, inkCanvas, liveCanvas, toolbar, onChange, confirmClear }) {
    const inkCtx = inkCanvas.getContext("2d");
    const liveCtx = liveCanvas.getContext("2d");
    const prefs = loadPrefs();

    let strokes = [];
    let undoStack = [];
    let redoStack = [];
    let tool = "text";
    let current = null;
    let active = null; // { id, kind: "draw" | "erase" }
    let hover = null; // posição do cursor da borracha (px da página)
    let eraseSnapshotTaken = false;
    let inkBottom = 0;
    let drawExtra = 0;
    let dpr = 1;
    let pageHeight = 0;
    const touches = new Map();

    const toolButtons = Array.from(toolbar.querySelectorAll("[data-ink-tool]"));
    const colorBox = toolbar.querySelector("[data-ink-colors]");
    const sizeButtons = Array.from(toolbar.querySelectorAll("[data-ink-size]"));
    const undoButton = toolbar.querySelector('[data-ink-action="undo"]');
    const redoButton = toolbar.querySelector('[data-ink-action="redo"]');
    const clearButton = toolbar.querySelector('[data-ink-action="clear"]');
    const fingerButton = toolbar.querySelector("[data-ink-finger]");
    const conditionalGroups = Array.from(toolbar.querySelectorAll("[data-show-for]"));

    /* --- geometria --- */

    function scale() {
      return (liveCanvas.getBoundingClientRect().width || page.clientWidth || pageUnits) / pageUnits;
    }

    function toUnits(event) {
      const rect = liveCanvas.getBoundingClientRect();
      const factor = rect.width / pageUnits || 1;
      return [
        Math.round(((event.clientX - rect.left) / factor) * 10) / 10,
        Math.round(((event.clientY - rect.top) / factor) * 10) / 10
      ];
    }

    function computeInkBottom() {
      inkBottom = 0;
      strokes.forEach((stroke) => {
        stroke.p.forEach((point) => {
          inkBottom = Math.max(inkBottom, point[1] + stroke.w / 2);
        });
      });
    }

    /* --- renderização --- */

    function redrawInk() {
      const s = scale();
      inkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      inkCtx.clearRect(0, 0, inkCanvas.width / dpr, inkCanvas.height / dpr);
      strokes.forEach((stroke) => paintStroke(inkCtx, stroke, s, 0, 0, 0.5));
    }

    function redrawLive() {
      const s = scale();
      liveCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      liveCtx.clearRect(0, 0, liveCanvas.width / dpr, liveCanvas.height / dpr);
      if (current) {
        paintStroke(liveCtx, current, s, 0, 0, 0.5);
      }
      if (tool === "eraser" && hover) {
        liveCtx.save();
        liveCtx.beginPath();
        liveCtx.arc(hover[0], hover[1], sizeTable.eraser[prefs.eraser.size] / 2 * 1.6, 0, Math.PI * 2);
        liveCtx.lineWidth = 1.5;
        liveCtx.strokeStyle = "rgba(244, 239, 232, 0.85)";
        liveCtx.fillStyle = "rgba(244, 239, 232, 0.08)";
        liveCtx.fill();
        liveCtx.stroke();
        liveCtx.restore();
      }
    }

    // Ajusta a altura da página (texto, desenho ou área extra) e o tamanho dos canvas.
    function layout() {
      const width = page.clientWidth;
      if (width <= 0) {
        return;
      }
      const savedScroll = scroller.scrollTop;
      textarea.style.height = "auto";
      const textHeight = textarea.scrollHeight;
      const height = Math.ceil(Math.max(
        scroller.clientHeight - 34,
        textHeight,
        inkBottom * (width / pageUnits) + 360,
        drawExtra
      ));
      textarea.style.height = `${height}px`;
      scroller.scrollTop = savedScroll;
      pageHeight = height;

      dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (width * height * dpr * dpr > maxCanvasPixels) {
        dpr = Math.sqrt(maxCanvasPixels / (width * height));
      }
      const pixelWidth = Math.round(width * dpr);
      const pixelHeight = Math.round(height * dpr);
      if (inkCanvas.width !== pixelWidth || inkCanvas.height !== pixelHeight) {
        inkCanvas.width = pixelWidth;
        inkCanvas.height = pixelHeight;
        liveCanvas.width = pixelWidth;
        liveCanvas.height = pixelHeight;
        redrawInk();
        redrawLive();
      }
    }

    /* --- histórico --- */

    function pushHistory() {
      undoStack.push(strokes);
      if (undoStack.length > historyLimit) {
        undoStack.shift();
      }
      redoStack = [];
    }

    function changed() {
      computeInkBottom();
      layout();
      updateToolbar();
      if (typeof onChange === "function") {
        onChange();
      }
    }

    function undo() {
      if (!undoStack.length) {
        return;
      }
      redoStack.push(strokes);
      strokes = undoStack.pop();
      redrawInk();
      changed();
    }

    function redo() {
      if (!redoStack.length) {
        return;
      }
      undoStack.push(strokes);
      strokes = redoStack.pop();
      redrawInk();
      changed();
    }

    function clearInk() {
      if (!strokes.length) {
        return;
      }
      pushHistory();
      strokes = [];
      redrawInk();
      changed();
    }

    /* --- barra de ferramentas --- */

    function savePrefs() {
      try {
        localStorage.setItem(prefsKey, JSON.stringify(prefs));
      } catch (error) {
        console.error("Erro ao salvar preferências da caneta:", error);
      }
    }

    function currentColor() {
      return tool === "pen" || tool === "highlighter" ? prefs[tool].color : palette[0];
    }

    function buildSwatches() {
      colorBox.replaceChildren();
      palette.forEach((color) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "note-swatch";
        button.dataset.inkColor = color;
        button.style.setProperty("--swatch", color);
        button.setAttribute("aria-label", `Cor ${color}`);
        button.addEventListener("click", () => {
          if (tool === "pen" || tool === "highlighter") {
            prefs[tool].color = color;
            savePrefs();
            updateToolbar();
          }
        });
        colorBox.append(button);
      });
    }

    function updateToolbar() {
      toolButtons.forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.inkTool === tool));
      });
      conditionalGroups.forEach((group) => {
        const visible = group.dataset.showFor.split(" ").includes(tool) &&
          (!("touchOnly" in group.dataset) || touchCapable);
        group.hidden = !visible;
      });
      colorBox.querySelectorAll(".note-swatch").forEach((swatch) => {
        const selected = (tool === "pen" || tool === "highlighter") && prefs[tool].color === swatch.dataset.inkColor;
        swatch.setAttribute("aria-pressed", String(selected));
      });
      const sizeKey = tool === "pen" || tool === "highlighter" || tool === "eraser" ? tool : "pen";
      sizeButtons.forEach((button) => {
        button.setAttribute("aria-pressed", String(Number(button.dataset.inkSize) === prefs[sizeKey].size));
      });
      toolbar.style.setProperty("--ink-color", tool === "eraser" ? "#f4efe8" : currentColor());
      undoButton.disabled = undoStack.length === 0;
      redoButton.disabled = redoStack.length === 0;
      clearButton.disabled = strokes.length === 0;
      if (fingerButton) {
        fingerButton.setAttribute("aria-pressed", String(prefs.finger));
      }
    }

    function setTool(next) {
      if (!["text", "pen", "highlighter", "eraser"].includes(next)) {
        return;
      }
      cancelCurrent();
      tool = next;
      hover = null;
      page.dataset.tool = next;
      if (next !== "text") {
        textarea.blur();
      }
      redrawLive();
      updateToolbar();
    }

    toolButtons.forEach((button) => {
      button.addEventListener("click", () => {
        setTool(button.dataset.inkTool);
        if (button.dataset.inkTool === "text") {
          textarea.focus({ preventScroll: true });
        }
      });
    });
    sizeButtons.forEach((button) => {
      button.addEventListener("click", () => {
        const key = tool === "highlighter" || tool === "eraser" ? tool : "pen";
        prefs[key].size = Number(button.dataset.inkSize);
        savePrefs();
        updateToolbar();
        redrawLive();
      });
    });
    undoButton.addEventListener("click", undo);
    redoButton.addEventListener("click", redo);
    clearButton.addEventListener("click", () => {
      if (typeof confirmClear === "function") {
        confirmClear(clearInk);
      } else {
        clearInk();
      }
    });
    if (fingerButton) {
      fingerButton.addEventListener("click", () => {
        prefs.finger = !prefs.finger;
        savePrefs();
        updateToolbar();
      });
    }

    /* --- desenho com ponteiro --- */

    function cancelCurrent() {
      if (current) {
        current = null;
        redrawLive();
      }
      if (active) {
        active = null;
      }
    }

    function localPoint(event) {
      const rect = liveCanvas.getBoundingClientRect();
      return [event.clientX - rect.left, event.clientY - rect.top];
    }

    function eraseAt(x, y) {
      const radius = sizeTable.eraser[prefs.eraser.size] / scale();
      const kept = strokes.filter((stroke) => !strokeHit(stroke, x, y, radius));
      if (kept.length === strokes.length) {
        return;
      }
      if (!eraseSnapshotTaken) {
        pushHistory();
        eraseSnapshotTaken = true;
      }
      strokes = kept;
      redrawInk();
      changed();
    }

    function beginGesture(event) {
      const [x, y] = toUnits(event);
      if (tool === "eraser") {
        active = { id: event.pointerId, kind: "erase" };
        eraseSnapshotTaken = false;
        hover = localPoint(event);
        eraseAt(x, y);
        redrawLive();
        return;
      }
      const s = scale();
      current = {
        t: tool,
        c: prefs[tool].color,
        w: Math.round((sizeTable[tool][prefs[tool].size] / s) * 10) / 10,
        p: [[x, y]]
      };
      active = { id: event.pointerId, kind: "draw" };
      redrawLive();
    }

    function extendGesture(event) {
      const samples = typeof event.getCoalescedEvents === "function" ? event.getCoalescedEvents() : [];
      const list = samples.length ? samples : [event];
      const s = scale();

      list.forEach((sample) => {
        if (active.kind === "erase") {
          const [x, y] = toUnits(sample);
          eraseAt(x, y);
          return;
        }
        const [x, y] = toUnits(sample);
        const last = current.p[current.p.length - 1];
        if (Math.hypot(x - last[0], y - last[1]) * s >= 0.8) {
          current.p.push([x, y]);
        }
      });

      if (active.kind === "erase") {
        hover = localPoint(event);
      } else {
        const lastPoint = current.p[current.p.length - 1];
        if (lastPoint[1] * s > pageHeight - 140) {
          drawExtra = Math.ceil(lastPoint[1] * s + 420);
          layout();
        }
      }
      redrawLive();
    }

    function finishGesture() {
      if (!active) {
        return;
      }
      if (active.kind === "draw" && current) {
        const stroke = current;
        current = null;
        pushHistory();
        strokes = [...strokes, stroke];
        paintStroke(inkCtx, stroke, scale(), 0, 0, 0.5);
        redrawLive();
        changed();
      }
      active = null;
    }

    liveCanvas.addEventListener("pointerdown", (event) => {
      if (tool === "text" || (event.pointerType === "mouse" && event.button !== 0)) {
        return;
      }
      event.preventDefault();
      try {
        liveCanvas.setPointerCapture(event.pointerId);
      } catch (error) {
        /* captura é opcional */
      }
      if (event.pointerType === "touch") {
        touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (touches.size > 1) {
          cancelCurrent(); // dois dedos: rolar a página em vez de desenhar
          return;
        }
        if (!prefs.finger) {
          return; // só rola
        }
      }
      if (!active) {
        beginGesture(event);
      }
    });

    liveCanvas.addEventListener("pointermove", (event) => {
      if (tool === "text") {
        return;
      }
      let deltaX = 0;
      let deltaY = 0;
      const isTouch = event.pointerType === "touch" && touches.has(event.pointerId);
      if (isTouch) {
        const previous = touches.get(event.pointerId);
        deltaX = event.clientX - previous.x;
        deltaY = event.clientY - previous.y;
        touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      }
      const drawing = active && active.id === event.pointerId;
      if (isTouch && !drawing) {
        scroller.scrollTop -= deltaY / touches.size;
        scroller.scrollLeft -= deltaX / touches.size;
        return;
      }
      if (drawing) {
        event.preventDefault();
        extendGesture(event);
      } else if (event.pointerType === "mouse" && tool === "eraser") {
        hover = localPoint(event);
        redrawLive();
      }
    });

    function endPointer(event) {
      touches.delete(event.pointerId);
      if (active && active.id === event.pointerId) {
        if (event.type === "pointercancel") {
          cancelCurrent();
        } else {
          finishGesture();
        }
      }
    }
    liveCanvas.addEventListener("pointerup", endPointer);
    liveCanvas.addEventListener("pointercancel", endPointer);
    liveCanvas.addEventListener("pointerleave", (event) => {
      if (event.pointerType === "mouse" && hover && !active) {
        hover = null;
        redrawLive();
      }
    });

    // Rolagem com a roda do mouse continua funcionando por cima do canvas.
    liveCanvas.addEventListener("wheel", (event) => {
      scroller.scrollTop += event.deltaY;
      scroller.scrollLeft += event.deltaX;
      event.preventDefault();
    }, { passive: false });

    // Ctrl/Cmd+Z e Ctrl+Y (ou Ctrl+Shift+Z) desfazem e refazem nos modos de desenho.
    const dialog = page.closest("dialog");
    (dialog || document).addEventListener("keydown", (event) => {
      if (tool === "text" || !(event.ctrlKey || event.metaKey)) {
        return;
      }
      if (/^(input|textarea|select)$/i.test(event.target.tagName)) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if (key === "y" || (key === "z" && event.shiftKey)) {
        event.preventDefault();
        redo();
      }
    });

    if (typeof ResizeObserver === "function") {
      new ResizeObserver(() => layout()).observe(scroller);
    }
    window.addEventListener("resize", layout);
    textarea.addEventListener("input", layout);

    buildSwatches();
    page.dataset.tool = tool;
    updateToolbar();

    return {
      setTool,
      layout,
      getStrokes: () => strokes,
      hasInk: () => strokes.length > 0,
      setStrokes(list) {
        cancelCurrent();
        strokes = sanitizeStrokes(list);
        undoStack = [];
        redoStack = [];
        drawExtra = 0;
        computeInkBottom();
        layout();
        redrawInk();
        redrawLive();
        updateToolbar();
      }
    };
  }

  window.QueroEstudarInk = { create, sanitizeStrokes, drawThumbnail };
})();
