import { test, describe, before } from "node:test";
import assert from "node:assert/strict";

// Test-only secret; never a real credential.
before(() => {
  process.env.JWT_SECRET = "test-secret-for-unit-tests-only";
});

function mockRes() {
  const res: any = { statusCode: 200, body: undefined };
  res.status = (c: number) => { res.statusCode = c; return res; };
  res.json = (b: unknown) => { res.body = b; return res; };
  return res;
}

describe("authUtils", () => {
  test("generateToken/verifyToken round-trip", async () => {
    const { generateToken, verifyToken } = await import("../authUtils");
    const token = generateToken({ userId: "u1", username: "alice", role: "admin" });
    const decoded = verifyToken(token);
    assert.equal(decoded.userId, "u1");
    assert.equal(decoded.role, "admin");
  });

  test("verifyToken rejects tampered and alg=none tokens", async () => {
    const { generateToken, verifyToken } = await import("../authUtils");
    const token = generateToken({ userId: "u1", username: "alice", role: "writer" });
    const [h, , s] = token.split(".");
    const forgedPayload = Buffer.from(JSON.stringify({ userId: "u1", username: "alice", role: "admin" })).toString("base64url");
    assert.equal(verifyToken(`${h}.${forgedPayload}.${s}`), null);
    const noneHeader = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    assert.equal(verifyToken(`${noneHeader}.${forgedPayload}.`), null);
  });

  test("hashPassword/comparePassword", async () => {
    const { hashPassword, comparePassword } = await import("../authUtils");
    const hash = await hashPassword("Sup3r$ecret!");
    assert.equal(await comparePassword("Sup3r$ecret!", hash), true);
    assert.equal(await comparePassword("wrong", hash), false);
  });

  test("throws instead of using a hard-coded secret when JWT_SECRET is missing", async () => {
    const { generateToken } = await import("../authUtils");
    const saved = process.env.JWT_SECRET;
    delete process.env.JWT_SECRET;
    try {
      assert.throws(() => generateToken({ userId: "u", username: "u", role: "admin" }), /JWT_SECRET/);
    } finally {
      process.env.JWT_SECRET = saved;
    }
  });
});

describe("authMiddleware", () => {
  test("protect rejects missing and invalid tokens with 401", async () => {
    const { protect } = await import("../authMiddleware");
    let called = false;
    const res1 = mockRes();
    protect({ headers: {}, cookies: {} } as any, res1, () => { called = true; });
    assert.equal(res1.statusCode, 401);
    const res2 = mockRes();
    protect({ headers: { authorization: "Bearer garbage" }, cookies: {} } as any, res2, () => { called = true; });
    assert.equal(res2.statusCode, 401);
    assert.equal(called, false);
  });

  test("protect accepts a valid Bearer token and sets req.user", async () => {
    const { protect } = await import("../authMiddleware");
    const { generateToken } = await import("../authUtils");
    const req: any = { headers: { authorization: `Bearer ${generateToken({ userId: "u2", username: "bob", role: "seo" })}` }, cookies: {} };
    let called = false;
    protect(req, mockRes(), () => { called = true; });
    assert.equal(called, true);
    assert.equal(req.user.role, "seo");
  });

  test("restrictTo('admin') blocks non-admin roles with 403", async () => {
    const { restrictTo } = await import("../authMiddleware");
    const mw = restrictTo("admin");
    const res = mockRes();
    let called = false;
    mw({ user: { userId: "u", username: "w", role: "writer" } } as any, res, () => { called = true; });
    assert.equal(res.statusCode, 403);
    assert.equal(called, false);
    mw({ user: { userId: "u", username: "a", role: "admin" } } as any, mockRes(), () => { called = true; });
    assert.equal(called, true);
  });
});

describe("instagram image proxy", () => {
  test("rejects non-Instagram and shell-injection URLs before running curl", async () => {
    const { proxyInstagramImage } = await import("../controllers/instagramController");
    for (const url of ['https://example.com/a.jpg"; id #', "http://127.0.0.1:5000/api/users", "$(id)"]) {
      const res: any = mockRes();
      res.send = (b: unknown) => { res.body = b; return res; };
      await proxyInstagramImage({ query: { url } } as any, res);
      assert.equal(res.statusCode, 400, url);
    }
  });
});
