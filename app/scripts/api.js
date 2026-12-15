(() => {
  const token = sessionStorage.getItem("queroestudar.token");

  async function request(path, options = {}) {
    const response = await fetch(path, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: token ? `Bearer ${token}` : "",
        ...(options.headers || {})
      }
    });

    if (response.status === 401) {
      sessionStorage.removeItem("queroestudar.token");
      window.location.href = "../../login.html";
      throw new Error("Sessão expirada.");
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || "Não foi possível acessar o servidor.");
    }
    return data;
  }

  async function binaryRequest(path, options = {}) {
    const response = await fetch(path, {
      ...options,
      headers: {
        Authorization: token ? `Bearer ${token}` : "",
        ...(options.headers || {})
      }
    });
    if (response.status === 401) {
      sessionStorage.removeItem("queroestudar.token");
      window.location.href = "../../login.html";
      throw new Error("Sessão expirada.");
    }
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.message || "Não foi possível transferir o arquivo.");
    }
    return response;
  }

  window.QueroEstudarApi = {
    get: (path) => request(path),
    post: (path, body) => request(path, { method: "POST", body: JSON.stringify(body) }),
    put: (path, body) => request(path, { method: "PUT", body: JSON.stringify(body) }),
    delete: (path) => request(path, { method: "DELETE" }),
    uploadMaterial: (material, blob) => binaryRequest("/api/materiais", {
      method: "POST",
      headers: {
        "Content-Type": "application/octet-stream",
        "X-Material-Title": encodeURIComponent(material.title),
        "X-Material-Name": encodeURIComponent(material.name),
        "X-Material-Type": material.type,
        "X-Material-Discipline": material.disciplineId || ""
      },
      body: blob
    }).then((response) => response.json()),
    downloadMaterial: (id) => binaryRequest(`/api/materiais/${id}/arquivo`).then((response) => response.blob()),
    academic: () => request("/api/sync/academico"),
    syncAcademic: (payload) => request("/api/sync/academico", {
      method: "POST",
      body: JSON.stringify(payload)
    })
  };
})();
