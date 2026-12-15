jest.mock("../backend/routes/db", () => ({
  query: jest.fn(),
  connect: jest.fn(),
  end: jest.fn()
}));

process.env.JWT_SECRET ||= "jest-only-test-secret";

const app = require("../backend/routes/server");
const database = require("../backend/routes/db");
const jwt = require("jsonwebtoken");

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

  test("sincronizar anotações não apaga disciplinas nem horários", async () => {
    const client = {
      query: jest.fn().mockResolvedValue({ rowCount: 0, rows: [] }),
      release: jest.fn()
    };
    database.connect.mockResolvedValue(client);
    const token = jwt.sign({ userId: "00000000-0000-4000-8000-000000000001" }, process.env.JWT_SECRET);

    const response = await fetch(`${baseUrl}/api/sync/academico`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ anotacoes: [] })
    });

    const queries = client.query.mock.calls.map(([query]) => query);
    expect(response.status).toBe(200);
    expect(queries.some((query) => /DELETE FROM (disciplines|class_schedules)/i.test(query))).toBe(false);
    expect(client.release).toHaveBeenCalled();
  });
});
