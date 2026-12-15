describe("Página de login", () => {
  beforeEach(() => {
    cy.visit("/login.html");
  });

  it("exibe o formulário de acesso", () => {
    cy.contains("h2", "Boas-vindas!").should("be.visible");
    cy.get("#email").should("be.visible");
    cy.get("#password").should("be.visible");
    cy.get("#login-form button[type='submit']").should("contain", "Entrar");
  });

  it("valida campos obrigatórios", () => {
    cy.get("#login-form button[type='submit']").click();
    cy.get("#login-mensagem").should("have.text", "Preencha o e-mail e a senha.");
  });

  it("aponta para a página de cadastro", () => {
    cy.contains("a", "Cadastre-se")
      .should("have.attr", "href", "cadastro.html");
  });
});
