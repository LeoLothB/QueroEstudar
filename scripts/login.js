const loginForm = document.querySelector("#login-form");
const loginMensagem = document.querySelector("#login-mensagem");

if (loginForm) {
  const emailInput = document.querySelector("#email");
  const senhaInput = document.querySelector("#password");
  const lembrarInput = document.querySelector("#remember");
  const campos = loginForm.querySelectorAll("input");

  const emailLembrado = localStorage.getItem("queroestudar.remembered-email");
  if (emailLembrado) {
    emailInput.value = emailLembrado;
    lembrarInput.checked = true;
  }

  loginForm.addEventListener("submit", async (evento) => {
    evento.preventDefault();

    campos.forEach((campo) => campo.removeAttribute("aria-invalid"));

    const email = emailInput.value.trim().toLowerCase();
    const senha = senhaInput.value;

    loginMensagem.classList.remove("is-success");

    if (!email || !senha) {
      loginMensagem.textContent = "Preencha o e-mail e a senha.";
      if (!email) emailInput.setAttribute("aria-invalid", "true");
      if (!senha) senhaInput.setAttribute("aria-invalid", "true");
      return;
    }

    if (!emailInput.checkValidity()) {
      emailInput.setAttribute("aria-invalid", "true");
      loginMensagem.textContent = "Informe um e-mail válido.";
      return;
    }

    const submitButton = loginForm.querySelector('button[type="submit"]');
    if (submitButton) submitButton.disabled = true;

    try {
      const response = await fetch("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, senha })
      });
      const result = await response.json();

      if (!response.ok) {
        if (response.status === 401) {
          emailInput.setAttribute("aria-invalid", "true");
          senhaInput.setAttribute("aria-invalid", "true");
        }
        loginMensagem.textContent = result.message || "Não foi possível realizar o login.";
        return;
      }

      sessionStorage.setItem("queroestudar.token", result.token);
      sessionStorage.setItem(
        "queroestudar.logged-user",
        JSON.stringify(result.user)
      );

      if (lembrarInput.checked) {
        localStorage.setItem("queroestudar.remembered-email", email);
      } else {
        localStorage.removeItem("queroestudar.remembered-email");
      }
      localStorage.removeItem("queroestudar.logged-user");

      loginMensagem.textContent = "Login realizado com sucesso.";
      loginMensagem.classList.add("is-success");
      window.location.href = "app/pages/dashboard.html";
    } catch (error) {
      console.error("Erro ao comunicar com a API de login:", error);
      loginMensagem.textContent = "Não foi possível conectar ao servidor. Verifique se a API está em execução.";
    } finally {
      if (submitButton) submitButton.disabled = false;
    }
  });

  campos.forEach((campo) => {
    campo.addEventListener("input", () => {
      campo.removeAttribute("aria-invalid");
      loginMensagem.textContent = "";
      loginMensagem.classList.remove("is-success");
    });
  });
}
