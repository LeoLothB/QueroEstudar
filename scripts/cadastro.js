const cadastroForm = document.querySelector("#cadastro-form");
const cadastroMensagem = document.querySelector("#cadastro-mensagem");

if (cadastroForm) {
  const campos = cadastroForm.querySelectorAll("input");

  cadastroForm.addEventListener("submit", (evento) => {
    evento.preventDefault();

    campos.forEach((campo) => campo.removeAttribute("aria-invalid"));

    const nome = document.querySelector("#full-name").value.trim();
    const email = document.querySelector("#email").value.trim().toLowerCase();
    const senha = document.querySelector("#password").value;
    const confirmarSenha = document.querySelector("#confirm-password").value;

    cadastroMensagem.classList.remove("is-success");

    if (!nome || !email || !senha || !confirmarSenha) {
      cadastroMensagem.textContent = "Preencha todos os campos obrigatórios.";
      cadastroForm.querySelectorAll("input").forEach((campo) => {
        if (!campo.value.trim()) {
          campo.setAttribute("aria-invalid", "true");
        }
      });
      return;
    }

    if (!document.querySelector("#email").checkValidity()) {
      document.querySelector("#email").setAttribute("aria-invalid", "true");
      cadastroMensagem.textContent = "Informe um e-mail válido.";
      return;
    }

    if (senha !== confirmarSenha) {
      document.querySelector("#password").setAttribute("aria-invalid", "true");
      document.querySelector("#confirm-password").setAttribute("aria-invalid", "true");
      cadastroMensagem.textContent = "As senhas não coincidem.";
      return;
    }

    let usuarios = [];
    try {
      usuarios = JSON.parse(localStorage.getItem("queroestudar.users") || "[]");
    } catch {
      usuarios = [];
    }
    const emailJaCadastrado = usuarios.some((usuario) => usuario.email === email);

    if (emailJaCadastrado) {
      document.querySelector("#email").setAttribute("aria-invalid", "true");
      cadastroMensagem.textContent = "E-mail já cadastrado.";
      return;
    }

    usuarios.push({ nome, email, senha });
    localStorage.setItem("queroestudar.users", JSON.stringify(usuarios));

    cadastroMensagem.textContent = "Cadastro realizado com sucesso.";
    cadastroMensagem.classList.add("is-success");
    cadastroForm.reset();

    window.setTimeout(() => {
      window.location.href = "login.html";
    }, 700);
  });

  campos.forEach((campo) => {
    campo.addEventListener("input", () => {
      campo.removeAttribute("aria-invalid");
      cadastroMensagem.textContent = "";
      cadastroMensagem.classList.remove("is-success");
    });
  });
}
