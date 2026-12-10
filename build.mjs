// Builds the published docs/index.html: src/index.html, with its images inlined, encrypted with a password.
// The page is static (GitHub Pages), so the password can't be checked on a server. Instead the whole
// page is encrypted (PBKDF2-SHA256 -> AES-256-GCM) and the browser decrypts it once the password is typed.
//
// Usage: PASSWORD=... node build.mjs
// The password is not stored in this repo because the repo is public.

import { readFileSync, writeFileSync } from "node:fs";
import { webcrypto as crypto } from "node:crypto";

const password = process.env.PASSWORD;
if (!password) { console.error("Set PASSWORD, e.g. PASSWORD=... node build.mjs"); process.exit(1); }

// Inline the images so they are encrypted too, instead of being served as public files.
// Each image is embedded once, in <img src>. The click-to-enlarge links around them get href="#",
// and a small script points them at the embedded image instead (browsers block links to data: URLs).
let html = readFileSync("src/index.html", "utf8");
html = html.replace(/<a href="img\/[\w.-]+\.png">/g, '<a href="#" class="zoom">');
html = html.replace(/src="img\/([\w.-]+\.png)"/g, (_, name) =>
  'src="data:image/png;base64,' + readFileSync("src/img/" + name).toString("base64") + '"');
html = html.replace("</body>", `<script>
document.querySelectorAll("a.zoom").forEach(async (a) => {
  const blob = await (await fetch(a.querySelector("img").src)).blob();
  a.href = URL.createObjectURL(blob);
  a.target = "_blank";
});
</script>
</body>`);
if (html.includes("img/")) { console.error("src/index.html still refers to img/ after inlining"); process.exit(1); }

const iterations = 600000;
const salt = crypto.getRandomValues(new Uint8Array(16));
const iv = crypto.getRandomValues(new Uint8Array(12));
const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations, hash: "SHA-256" },
  base, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(html)));
const b64 = (a) => Buffer.from(a).toString("base64");

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Lung cancer risk</title>
<style>
:root { color-scheme: light dark; --bg: #fcfcfb; --fg: #0b0b0b; --muted: #898781; --border: rgba(11,11,11,0.2); --t: #2a78d6; }
@media (prefers-color-scheme: dark) { :root { --bg: #1a1a19; --fg: #f0efec; --border: rgba(255,255,255,0.2); --t: #3987e5; } }
body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: var(--bg); color: var(--fg);
  font: 15px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
form { display: flex; flex-direction: column; gap: 10px; width: 260px; }
input, button { font: inherit; padding: 8px 10px; border-radius: 6px; border: 1px solid var(--border); background: transparent; color: inherit; }
button { background: var(--t); border-color: var(--t); color: #fff; cursor: pointer; }
#msg { color: var(--muted); min-height: 1.5em; margin: 0; }
</style>
</head>
<body>
<form id="f">
  <label for="pw">Password</label>
  <input id="pw" type="password" autocomplete="current-password" autofocus>
  <button>Open</button>
  <p id="msg"></p>
</form>
<script>
const SALT = "${b64(salt)}", IV = "${b64(iv)}", ITER = ${iterations};
const CT = "${b64(ct)}";
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function unlock(pw) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: bytes(SALT), iterations: ITER, hash: "SHA-256" },
    base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes(IV) }, key, bytes(CT));
  const html = new TextDecoder().decode(pt);
  sessionStorage.setItem("pw", pw);  // so a reload in the same tab doesn't ask again
  document.open(); document.write(html); document.close();
}
const msg = document.getElementById("msg");
document.getElementById("f").addEventListener("submit", async (e) => {
  e.preventDefault();
  msg.textContent = "Checking…";
  try { await unlock(document.getElementById("pw").value); }
  catch { msg.textContent = "Wrong password."; }
});
const saved = sessionStorage.getItem("pw");
if (saved) unlock(saved).catch(() => sessionStorage.removeItem("pw"));
</script>
</body>
</html>
`;
writeFileSync("docs/index.html", page);
console.log(`Wrote docs/index.html (${(page.length / 1e6).toFixed(1)} MB)`);
