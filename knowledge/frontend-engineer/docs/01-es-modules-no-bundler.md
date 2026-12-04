# Native ES modules, no bundler

**Sources**
- MDN *JavaScript modules*: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules
- MDN `Worker()` constructor (`type` option): https://developer.mozilla.org/en-US/docs/Web/API/Worker/Worker

## What MDN says
- Modules "are automatically in **strict mode**, and you can only use `import` and `export` statements in modules. At runtime, modules are executed
  in their own scope, not in the global scope."
- Load with `<script type="module" src="js/main.js"></script>`. Import paths are relative (`./`, `../`) or absolute URLs. Bare specifiers
  (`'lodash'`) need an import map.
- "you need to make sure that your server is serving them with a Content-Type header that contains a JavaScript MIME type such as
  `text/javascript`. If you don't, you'll get a strict MIME type checking error … and the browser won't run your JavaScript."
- Project rule (CLAUDE.md): always serve over http(s) (`npx http-server public -p 8080`). Workers and IndexedDB need it, and so do modules
  in practice.
- `new Worker(url, { type: 'module' })` creates a module worker; the default `type` is `'classic'`. **Our engine worker must stay classic**, because
  opencv.js is loaded with `importScripts`.

## Rules for this project
- `public/index.html` loads only `js/main.js` as a module. Everything else is imported from there. No globals except what a test hook needs.
- Layers (docs/00-architecture.md §1): UI views → controller/state → services (compute client, storage repos, image) → workers. Views never
  call `indexedDB` or `postMessage` directly.
- Every file starts with a one-line comment saying what it owns.
