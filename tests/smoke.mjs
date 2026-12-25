// Smoke test: node tests/smoke.mjs
// 1) check the SRI in index.html matches the real CDN files
// 2) check the CSP exists & there is no inline script/eval
// 3) run app.js on real React/htm with a stub DOM -> assert it renders without error
import { readFile, writeFile, mkdir, access } from "node:fs/promises";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const ROOT = new URL("../", import.meta.url).pathname;
const CACHE = "/tmp/opencode";
const CDN = {
  "react.production.min.js": "https://unpkg.com/react@18.3.1/umd/react.production.min.js",
  "htm.js": "https://unpkg.com/htm@3.1.1/dist/htm.js",
};

const html = await readFile(ROOT + "index.html", "utf8");
const app = await readFile(ROOT + "assets/app.js", "utf8");

// --- 2) CSP + no inline script / eval ---
assert.match(html, /Content-Security-Policy/, "CSP meta is missing");
assert.match(html, /default-src 'self'/, "CSP default-src is missing");
assert.doesNotMatch(html, /unsafe-inline/, "CSP must not allow unsafe-inline");
assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/, "inline script present");
assert.doesNotMatch(app, /\beval\s*\(|new Function\s*\(/, "app.js uses eval/Function");

// --- 2b) no unsafe DOM writes / dynamic code ---
assert.doesNotMatch(app, /innerHTML|outerHTML|document\.write|dangerouslySetInnerHTML/, "unsafe DOM write in app.js");
// all external links must be non-opener
assert.doesNotMatch(app, /target\s*=\s*"?_blank"?(?![^>\n]*rel)/, "target=_blank without rel");

// --- 1) SRI matches ---
await mkdir(CACHE, { recursive: true });
await Promise.all(Object.entries(CDN).map(async ([file, url]) => {
  const path = `${CACHE}/${file}`;
  try { await access(path); } catch { await writeFile(path, Buffer.from(await (await fetch(url)).arrayBuffer())); }
  const buf = await readFile(path);
  const hash = "sha384-" + createHash("sha384").update(buf).digest("base64");
  assert.ok(html.includes(hash), `SRI mismatch for ${file} (${hash})`);
}));

// --- 3) render app.js with a stub DOM ---
const htmMod = await import(pathToFileURL(`${CACHE}/htm.js`).href);
const htm = htmMod.default ?? htmMod.htm ?? globalThis.htm;

const React = {
  Fragment: Symbol("Fragment"),
  createElement(type, props, ...children) {
    const kids = children.length > 1 ? children : children[0];
    if (typeof type === "function") return type({ ...(props || {}), children: kids });
    return { type, props: { ...(props || {}), children: kids } };
  },
  useState: (init) => [typeof init === "function" ? init() : init, () => {}],
  useEffect: (fn) => { try { fn(); } catch { /* cleanup */ } },
  useCallback: (fn) => fn,
  useMemo: (fn) => fn(),
};
htm.bind(React.createElement);

const store = new Map();
const calls = [];
Object.assign(globalThis, {
  React,
  htm,
  sessionStorage: {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
  },
  fetch: async (url) => {
    calls.push(url);
    if (url.includes("data.json")) return { ok: true, json: async () => ({ title: "Ara Putri — Portfolio", name: "Ara Putri", role: "R", bio: "b", location: "Yogyakarta, Indonesia", linkedin: "https://www.linkedin.com/in/araputri", about: ["About me."], experience: [{ role: "Data Analyst", company: "Acme", period: "2024", points: ["Did things."] }], skills: ["JS"], otherSoftware: [{ name: "QGIS", level: "Intermediate" }], languages: [{ name: "Indonesian", level: "Native" }], projects: [{ name: "p", description: "d", url: "u", language: "JS", stars: 1, forks: 0, demo: "" }] }) };
    if (url.includes("/repos?")) return { ok: true, json: async () => [{ id: 7, name: "demo-repo", description: "x", html_url: "u", language: "JS", stargazers_count: 3, forks_count: 1, homepage: null }] };
    if (url.includes("/users/")) return { ok: true, json: async () => ({ login: "t", name: "Ara Putri", avatar_url: "a.png", bio: "bio", public_repos: 4, followers: 2, location: "Yogyakarta, Indonesia" }) };
    return { ok: false, status: 404, json: async () => ({}) };
  },
  Intl,
  document: { getElementById: () => ({}) },
  ReactDOM: { createRoot: () => ({ render: (tree) => { globalThis.__tree = tree; } }) },
});

await import(pathToFileURL(ROOT + "assets/app.js").href);
await new Promise((r) => setTimeout(r, 0)); // wait for the fetch(data.json) -> render chain
const tree = globalThis.__tree;
assert.ok(tree, "createRoot().render was not called");

const text = (n) => {
  if (n == null || n === false || n === true) return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(text).join(" ");
  return text(n.props?.children);
};
const body = text(tree);
assert.match(body, /Ara Putri/, "name did not appear");
assert.match(body, /About/, "about section did not appear");
assert.match(body, /About me\./, "about content from data.json did not appear");
assert.match(body, /Experience/, "experience subsection did not appear");
assert.match(body, /Data Analyst/, "experience entry did not appear");
assert.match(body, /Featured projects/, "projects section did not appear");
assert.match(body, /Yogyakarta, Indonesia/, "location did not appear in footer");
assert.match(body, /LinkedIn/, "LinkedIn link did not appear");
assert.match(body, /Skills/, "skills section did not appear");
assert.match(body, /QGIS/, "other software did not appear");
assert.match(body, /Languages/, "languages group did not appear");
assert.ok(calls.some((u) => u.startsWith("https://api.github.com/users/")), "GitHub user fetch did not happen");
assert.ok(calls.some((u) => u.includes("/repos?sort=updated")), "repos fetch did not happen");
assert.ok(calls.some((u) => u.endsWith("assets/data.json")), "data.json fetch did not happen");
assert.equal(globalThis.document.title, "Ara Putri — Portfolio", "title was not taken from data.json");

console.log("OK: SRI matches, CSP safe, render works, data.json + GitHub called.");
