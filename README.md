# Lung cancer risk: Tammemägi 2011 vs. HUNT

A static page comparing two published lung cancer risk models, served at https://lungrisk.lpein.com behind a password.

- `src/index.html`: the page, with both models in JavaScript. Edit this one.
- `src/img/`: excerpts from the two papers (sources cited on the page)
- `docs/`: the only folder GitHub Pages serves (so `src/` stays unpublished). `docs/index.html` is built from `src/` and encrypted, so don't edit it by hand.

After editing `src/`, rebuild and commit `docs/index.html`:

```
PASSWORD=... node build.mjs
```

The build inlines the images and encrypts the whole page (PBKDF2 + AES-GCM). The browser decrypts it once the password is entered. Each build uses a new random salt, so `index.html` changes on every build even if `src/` didn't.
