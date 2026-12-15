jest.mock("../backend/routes/db", () => ({
  query: jest.fn(),
  end: jest.fn()
}));

const app = require("../backend/routes/server");

let server;
let baseUrl;

beforeAll((done) => {
  server = app.listen(0, "127.0.0.1", () => {
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    done();
  });
});

afterAll((done) => {
  server.close(done);
});

describe("Servidor Express", () => {
  test("entrega a página de login", async () => {
    const response = await fetch(`${baseUrl}/login.html`);
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain("Boas-vindas!");
  });

  test("rejeita cadastro com campos incompletos", async () => {
    const response = await fetch(`${baseUrl}/api/auth/cadastro`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    });

    expect(response.status).toBe(400);
  });
});
