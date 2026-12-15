const cadastroForm = document.querySelector("#cadastro-form");
const cadastroMensagem = document.querySelector("#cadastro-mensagem");

if (cadastroForm) {
  const campos = cadastroForm.querySelectorAll("input");

  cadastroForm.addEventListener("submit", async (evento) => {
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

    const submitButton = cadastroForm.querySelector('button[type="submit"]');
    if (submitButton) submitButton.disabled = true;

    try {
      const response = await fetch("http://localhost:3000/api/auth/cadastro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome, email, senha })
      });
      const result = await response.json();

      if (!response.ok) {
        if (response.status === 409) {
          document.querySelector("#email").setAttribute("aria-invalid", "true");
        }
        cadastroMensagem.textContent = result.message || "Não foi possível realizar o cadastro.";
        return;
      }

      cadastroMensagem.textContent = "Cadastro realizado com sucesso.";
      cadastroMensagem.classList.add("is-success");
      cadastroForm.reset();

      window.setTimeout(() => {
        window.location.href = "login.html";
      }, 700);
    } catch (error) {
      console.error("Erro ao comunicar com a API de cadastro:", error);
      cadastroMensagem.textContent = "Não foi possível conectar ao servidor. Verifique se a API está em execução.";
    } finally {
      if (submitButton) submitButton.disabled = false;
    }
  });

  campos.forEach((campo) => {
    campo.addEventListener("input", () => {
      campo.removeAttribute("aria-invalid");
      cadastroMensagem.textContent = "";
      cadastroMensagem.classList.remove("is-success");
    });
  });
}
