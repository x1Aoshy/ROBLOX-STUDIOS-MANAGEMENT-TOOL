import { test, describe } from "node:test";
import assert from "node:assert/strict";

import { safeUrl, safeMediaUrl } from "./safe-url.ts";

/*
 * SECURITY.md #7: avatarUrl / imageUrl / attachment URLs vienen de la base, que
 * es escribible por clientes, y acaban en `src` y en `window.open`. Un
 * `data:text/html,...` abierto en pestaña nueva es XSS almacenado.
 */

describe("esquemas rechazados", () => {
  const dangerous = [
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    "JAVASCRIPT:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
    "data:image/svg+xml,<svg onload=alert(1)>",
    "vbscript:msgbox(1)",
    "file:///etc/passwd",
    "about:blank",
    "blob:javascript:alert(1)",
  ];

  for (const value of dangerous) {
    test(`rechaza ${value.slice(0, 40)}`, () => {
      assert.equal(safeUrl(value), null);
      assert.equal(safeMediaUrl(value), undefined);
    });
  }

  test("rechaza esquemas ofuscados con espacios y control chars", () => {
    assert.equal(safeUrl("  javascript:alert(1)"), null);
    assert.equal(safeUrl("\tjavascript:alert(1)"), null);
    assert.equal(safeUrl("\njavascript:alert(1)"), null);
  });

  test("rechaza URLs protocol-relative", () => {
    // Heredan el esquema de la página pero apuntan fuera del origen.
    assert.equal(safeUrl("//evil.example/x.png"), null);
  });
});

describe("esquemas aceptados", () => {
  const safe = [
    "https://cdn.example.com/avatar.png",
    "http://localhost:3000/x.png",
    "blob:https://example.com/2b3c-4d5e",
  ];

  for (const value of safe) {
    test(`acepta ${value}`, () => {
      assert.equal(safeUrl(value), value);
      assert.equal(safeMediaUrl(value), value);
    });
  }

  test("acepta rutas relativas del propio origen", () => {
    assert.equal(safeUrl("/uploads/a.png"), "/uploads/a.png");
    assert.equal(safeUrl("./a.png"), "./a.png");
    assert.equal(safeUrl("../a.png"), "../a.png");
    assert.equal(safeUrl("a.png"), "a.png");
  });
});

describe("valores vacíos", () => {
  test("null/undefined/vacío no rompen", () => {
    for (const value of [null, undefined, "", "   "]) {
      assert.equal(safeUrl(value), null);
      // undefined para que React omita el atributo en vez de pintar src="null".
      assert.equal(safeMediaUrl(value), undefined);
    }
  });
});
