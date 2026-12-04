<!-- Two real-shaped handoffs Atlas received in the engine phase -->
Summary:      Implemented extractPalette with Lab k-means; centers converted back via float Lab (CV_32FC3). Fixture passes.
Files:        public/worker/extract-palette.js, public/worker/color-convert.js
Tests:        added tests/engine.spec.js (fixture, heap) / run / 2 passed
Interfaces:   none
Risks:        8-bit Lab round trip loses up to 7 levels on pure green; avoided by float conversion.
Next:         color-science-expert needs to review merge threshold ΔE2000 < 3 for near-duplicates

Summary:      cv-client watchdog and respawn per protocol v1; ready timeout 30 s.
Files:        public/cv.worker.js, public/js/compute/cv-client.js
Tests:        added tests/watchdog.spec.js / run / 1 failed (respawn race)
Interfaces:   protocol: added `progress.stage = 'loading'`
Risks:        respawn race when two jobs time out together
Next:         none
