# Sample photos

`sunset.jpg` and `forest.jpg` (1024x683 JPEG, about 55-65 KB each) are **generated images, not photographs**.
They were drawn in Chromium canvas (gradients, shapes, seeded noise) and saved with `toDataURL('image/jpeg', 0.8)`.
No third-party image is used, so there is no license obligation. They are released as CC0 / public domain by the project.
Reason: a photo download needs a verified public-domain source, and generated images avoid any licensing doubt.
If real photos are added later, record source URL and license here.

`nine-patch-quilt.jpg` (360x360 JPEG, about 20 KB) is the in-app **"Try a sample photo"** image on the start view
(`public/js/app/controller.js`, `useSamplePhoto`). It is `public/eval/images/04-nine-patch-quilt.png` from the generated
evaluation set (`tests/eval/make-eval-set.mjs`), converted to JPEG quality 88. Also generated, also CC0. Test: `tests/e2e/sample-photo.spec.cjs`.
