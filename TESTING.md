# OpenGuide v0.4.0 — verification and changes

Tested December 29, 2026, in a Linux virtual machine. The production extension still uses plain JavaScript, HTML and CSS with no server or runtime dependencies.

## Changes in v0.4.0

- Captured screenshots automatically remove substantial, nearly solid black padding from opposing edges. Black-only, transparent, thin-border, asymmetric, and ordinary dark UI frames are preserved. The viewport click marker stays aligned when trimming video letterboxing; image-relative marks are remapped when trimming a stored image.
- The editor provides individual and bulk black-border trim for older saved guides. Crop detection was validated against all eight images in the supplied example: 1920 × 1920 frames trimmed to 1920 × 919. The example PDF and screenshots are **not** included in this ZIP.
- Collapse individual steps or screenshots, or collapse/hide all at once. Preview/HTML/JSON/PDF output still includes the complete guide. Drag the grip beside each step to reorder; arrow keys on a focused grip are an accessible alternative. Duplicating, deleting, annotation/redaction, and uploads remain available.
- New regression tests passed in real headless Chromium for native drag-and-drop, keyboard rearrangement, individual/all collapse and expand, preview ignoring collapsed state, actual video letterbox trimming, manual/bulk trim and marker remapping, and every prior editor/export test.

## Prior v0.3.0 improvements

- The background worker explicitly arms the injected recorder in the main page before reporting that recording has started. If a restricted iframe prevents injection in every frame, it retries the main page. A missing recorder produces an understandable error instead of a seemingly successful recording with no events.
- A failed action message triggers a state resync rather than permanently disabling the content script. Late state responses cannot overwrite a newer session configuration.
- Live screenshot requests begin when valid actions arrive; guide writes remain ordered. Capture requests have bounded timeouts and the offscreen capture document is closed even when cleanup messaging fails. Limited mode remains rate-limited and cannot guarantee all transitional screenshots.
- Pending field edits are recorded before a subsequent click, and flushed on pause/stop even if the input has not lost focus. Nested native select labels no longer include all option text. Optional ordinary-field text stays off by default, with additional sensitive label checks.
- The popup reports missing screenshots separately; the editor handles the final recorder storage update when the recording ends, saves on visibility changes, avoids duplicate paste events, and protects an active recording from stale editor writes.

## Verified in the VM

| Layer | Result |
| --- | --- |
| Original v0.2.0 Node tests | Passed; existing tests mocked Chrome APIs. |
| v0.4.0 Node regression tests | Passed: background worker, tab isolation, multi-frame arming, ordered screenshot saves, manual screenshot, pause/resume, final-field flush, fallback, stop, failed arming; recorder label/field logic and opt-in privacy. |
| Real headless Chromium 158 | Passed: trusted pointer and keyboard events, text before submit, native dropdown, markers, synthetic screenshots, pause and unblurred text. The extension messaging bridge was mocked in this test. |
| Real headless Chromium 158 | Passed: actual editor UI import, edit, note, reorder, duplicate, pixel-level redaction, preview, backup JSON, standalone HTML, Print/PDF popup and PDF output, reload persistence, final storage update. |
| Real headless Chromium 158 | Passed: actual popup UI controls with mocked extension messages; actual video/canvas still-image capture pipeline with a synthetic local video stream, session checks and stop. |
| Native unpacked extension in Chrome/Edge | **Not verified in the VM for v0.4.0.** The available cloud browser blocked the extensions manager; the separate headless Chromium build does not load extension workers. The real `chrome.tabCapture` permission handshake, browser-toolbar invocation, cross-origin navigation, and Windows/Edge-specific behavior still require a full browser smoke test. |

Screenshots used only a synthetic test form; no actual user content or credentials. No live site or external services are needed to run OpenGuide.

## Quick smoke test on Chrome or Edge

1. Replace the files in your existing OpenGuide folder (do not remove the extension). Reload it in the browser extensions manager, and refresh the website tab before testing.
2. Open a normal website with a simple, non-sensitive form. Start a guide and wait for the popup's live-ready or limited-mode indicator. If the recorder cannot arm, the popup should display an error.
3. Click a few buttons. Type a harmless value, then click another button. With **Include text** enabled the text step should appear before that button; with it disabled the value must not be included. Test pausing, one ignored click, resume, then stop while a field is still focused.
4. Verify the step and screenshot counts. Click **Stop & edit guide**; check images, collapse and drag steps, trim any previously captured black borders, edit the instructions and export HTML or use **Print / PDF**. If no steps or screenshots appear, copy the status/warning and look at the extension's Errors/service-worker console in the extension manager. Don't share screenshots with sensitive data.

## Run the regression tests

From the OpenGuide folder with Node.js installed:

```sh
node --test tests/recording.test.cjs tests/crop.test.cjs
```

Optional real-browser integration test (development-only dependency):

```sh
npm install --no-save playwright
npx playwright install chromium
node tests/browser.test.cjs
```

Set `CHROMIUM_PATH` if using another already-installed Chromium binary. The tests intentionally use a synthetic local form and mock the extension messaging/permissions boundary; they do not replace the actual unpacked extension smoke test. The tests create temporary artifacts and remove them on completion.
