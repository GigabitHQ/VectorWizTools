import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  escapeHtml,
  parseInstagramMediaUrl,
  parseAllowedAiImageUrl,
  isAllowedQuoteUpload,
  contentDisposition,
  parseTrustProxy,
  parseCorsOrigins,
  stripProtectedFields,
} from "../security";

describe("escapeHtml", () => {
  test("escapes HTML metacharacters", () => {
    assert.equal(escapeHtml(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });
  test("handles null/undefined/numbers", () => {
    assert.equal(escapeHtml(undefined), "");
    assert.equal(escapeHtml(null), "");
    assert.equal(escapeHtml(5), "5");
  });
});

describe("parseInstagramMediaUrl", () => {
  test("accepts Instagram and Facebook CDN https URLs", () => {
    assert.ok(parseInstagramMediaUrl("https://scontent-lhr8-1.cdninstagram.com/v/t51/abc_n.jpg?x=1"));
    assert.ok(parseInstagramMediaUrl("https://scontent.xx.fbcdn.net/v/abc.jpg"));
  });
  test("rejects other hosts, look-alike hosts and non-https", () => {
    assert.equal(parseInstagramMediaUrl("https://evil.com/cdninstagram.com/a.jpg"), null);
    assert.equal(parseInstagramMediaUrl("https://cdninstagram.com.evil.com/a.jpg"), null);
    assert.equal(parseInstagramMediaUrl("http://scontent.cdninstagram.com/a.jpg"), null);
    assert.equal(parseInstagramMediaUrl("http://169.254.169.254/latest/meta-data"), null);
    assert.equal(parseInstagramMediaUrl("file:///etc/passwd"), null);
    assert.equal(parseInstagramMediaUrl("https://user:pw@scontent.cdninstagram.com/a.jpg"), null);
    assert.equal(parseInstagramMediaUrl("https://scontent.cdninstagram.com:8443/a.jpg"), null);
  });
  test("rejects shell-injection payloads that are not valid allowed URLs", () => {
    assert.equal(parseInstagramMediaUrl('"; rm -rf / #'), null);
    assert.equal(parseInstagramMediaUrl("$(id)"), null);
    assert.equal(parseInstagramMediaUrl(undefined), null);
  });
});

describe("parseAllowedAiImageUrl", () => {
  test("accepts known AI provider hosts", () => {
    assert.ok(parseAllowedAiImageUrl("https://image.pollinations.ai/prompt/cat?width=1024", ""));
    assert.ok(parseAllowedAiImageUrl("https://oaidalleapiprodscus.blob.core.windows.net/private/img.png", ""));
    assert.ok(parseAllowedAiImageUrl("https://pbxt.replicate.delivery/abc/out.png", ""));
  });
  test("rejects internal/metadata/other hosts", () => {
    assert.equal(parseAllowedAiImageUrl("http://localhost:5000/api/users", ""), null);
    assert.equal(parseAllowedAiImageUrl("https://169.254.169.254/latest", ""), null);
    assert.equal(parseAllowedAiImageUrl("https://someone.blob.core.windows.net/x.png", ""), null);
    assert.equal(parseAllowedAiImageUrl("not a url", ""), null);
  });
  test("supports extra hosts from configuration", () => {
    assert.equal(parseAllowedAiImageUrl("https://img.example.com/a.png", ""), null);
    assert.ok(parseAllowedAiImageUrl("https://img.example.com/a.png", "*.example.com"));
  });
});

describe("isAllowedQuoteUpload", () => {
  test("allows design formats regardless of case", () => {
    for (const n of ["logo.png", "LOGO.JPG", "art.ai", "file.eps", "a.pdf", "b.svg", "c.zip", "d.PSD"]) {
      assert.equal(isAllowedQuoteUpload(n), true, n);
    }
  });
  test("blocks executable/HTML content and missing extensions", () => {
    for (const n of ["x.html", "x.htm", "x.js", "x.exe", "x.php", "noext", "x.png.html"]) {
      assert.equal(isAllowedQuoteUpload(n), false, n);
    }
    assert.equal(isAllowedQuoteUpload(undefined), false);
  });
});

describe("contentDisposition", () => {
  test("produces a header value without non-ASCII or quote characters in filename=", () => {
    const v = contentDisposition('résumé "final".pdf');
    assert.match(v, /^attachment; filename="r_sum_ _final_\.pdf"; filename\*=UTF-8''/);
    assert.ok(/^[\x20-\x7e]*$/.test(v));
  });
  test("strips path components and CR/LF", () => {
    const v = contentDisposition("../../etc/pass\r\nwd.txt");
    assert.ok(!v.includes("\n") && !v.includes("\r"));
    assert.ok(!v.includes("../"));
  });
});

describe("parseTrustProxy / parseCorsOrigins", () => {
  test("trust proxy parsing", () => {
    assert.equal(parseTrustProxy(undefined), true);
    assert.equal(parseTrustProxy(""), true);
    assert.equal(parseTrustProxy("false"), false);
    assert.equal(parseTrustProxy("1"), 1);
    assert.equal(parseTrustProxy("loopback"), "loopback");
  });
  test("cors origins parsing", () => {
    assert.equal(parseCorsOrigins(undefined), undefined);
    assert.equal(parseCorsOrigins("  "), undefined);
    assert.deepEqual(parseCorsOrigins("https://a.com/, https://b.com"), ["https://a.com", "https://b.com"]);
  });
});

describe("stripProtectedFields (CMS mass-assignment guard)", () => {
  test("removes id/toolId/timestamps and keeps editable fields", () => {
    const out = stripProtectedFields({ id: "x", toolId: "t", createdAt: "c", updatedAt: "u", question: "Q", answer: "A" });
    assert.deepEqual(out, { question: "Q", answer: "A" });
  });
  test("non-object bodies become an empty object", () => {
    assert.deepEqual(stripProtectedFields(null), {});
    assert.deepEqual(stripProtectedFields("str"), {});
    assert.deepEqual(stripProtectedFields([1, 2]), {});
  });
  test("does not mutate the input", () => {
    const input = { id: "x", metaTitle: "T" };
    stripProtectedFields(input);
    assert.equal(input.id, "x");
  });
});
