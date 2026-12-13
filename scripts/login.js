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

  loginForm.addEventListener("submit", (evento) => {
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

    let usuarios = [];
    try {
      usuarios = JSON.parse(localStorage.getItem("queroestudar.users") || "[]");
    } catch {
      usuarios = [];
    }
    const usuario = usuarios.find((item) => item.email === email && item.senha === senha);

    if (!usuario) {
      emailInput.setAttribute("aria-invalid", "true");
      senhaInput.setAttribute("aria-invalid", "true");
      loginMensagem.textContent = "Usuário/senha incorreto.";
      return;
    }

    sessionStorage.setItem("queroestudar.logged-user", JSON.stringify({
      nome: usuario.nome,
      email: usuario.email
    }));

    if (lembrarInput.checked) {
      localStorage.setItem("queroestudar.remembered-email", email);
      localStorage.setItem("queroestudar.logged-user", JSON.stringify({
        nome: usuario.nome,
        email: usuario.email
      }));
    } else {
      localStorage.removeItem("queroestudar.remembered-email");
      localStorage.removeItem("queroestudar.logged-user");
    }

    loginMensagem.textContent = "Login realizado com sucesso.";
    loginMensagem.classList.add("is-success");
    window.location.href = "app/pages/dashboard.html";
  });

  campos.forEach((campo) => {
    campo.addEventListener("input", () => {
      campo.removeAttribute("aria-invalid");
      loginMensagem.textContent = "";
      loginMensagem.classList.remove("is-success");
    });
  });
}
