# Deploying and verifying the static site

**Sources**
- Netlify *Create deploys*: https://docs.netlify.com/deploy/create-deploys/
- Netlify *Redirects and rewrites*: https://docs.netlify.com/routing/redirects/
- Project: `docs/04-netlify-deployment.md` §5 (deploy checklist)

## What Netlify says
- Deploys are atomic, and Git-connected continuous deployment is the recommended path (push to `main` → deploy). The CLI (`netlify deploy --prod`) and
  drag-and-drop also work.
- Redirect rules have `force` ("Whether to override any existing content in the path or not; false by default"). We have **no** redirects: no SPA
  fallback, so missing files are real 404s.

## Checklist after each deploy
1. `node knowledge/netlify-deploy-engineer/examples/03-post-deploy-check/check-deploy.mjs https://<site>.netlify.app` → `DEPLOY OK`.
2. In Chrome, open the site: status reaches "Ready". DevTools Console has no CSP errors (check both the page and worker contexts).
3. Extract a palette, reload, and confirm it's still in the library.
4. Record the `Content-Encoding` the script reports for opencv.js (Netlify chooses it).
