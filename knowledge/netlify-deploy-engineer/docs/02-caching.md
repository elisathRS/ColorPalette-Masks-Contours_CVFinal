# Caching: Netlify edge vs browser, immutable OpenCV

**Sources**
- Netlify *Caching overview*: https://docs.netlify.com/platform/caching/
- MDN `Cache-Control`: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control

## What the sources say
- Netlify: "Static asset responses on Netlify are cached on Netlify's global edge nodes and **automatically invalidated whenever a deploy changes the
  content** … we treat static asset responses as fresh for up to one year and ignore any attempts to set cache control headers with a shorter max-age."
- Defaults for static assets: `Netlify-CDN-Cache-Control: public, s-maxage=31536000, must-revalidate` and
  **`Cache-Control: public, max-age=0, must-revalidate`** (the browser revalidates every time).
- MDN: "The `immutable` response directive indicates that the response will not be updated while it's fresh", e.g.
  `Cache-Control: public, max-age=604800, immutable`. "A modern best practice for static resources is to include version/hashes in their URLs, while
  never modifying the resources".

## Rules for this project
- `/vendor/opencv-4.13.0/*`: `public, max-age=31536000, immutable`. The version is in the path, so an upgrade means a **new folder**
  (`/vendor/opencv-4.14.0/`) plus updating `OPENCV_URL` in the worker. Never overwrite a file in place.
- Everything else (HTML, JS modules, worker): keep `max-age=0, must-revalidate`, so a deploy is visible on the next load.
