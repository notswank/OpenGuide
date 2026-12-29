# OpenGuide

OpenGuide is a lightweight, local-first, open-source guide creation tool for Chrome and Microsoft Edge. It is written with plain HTML, CSS and JavaScript and has no server, account, dependencies, or paid service.

## Features

- Record browser clicks as guide steps and capture screenshots with automatic black-border trimming.
- Edit instructions and notes, collapse steps and images, drag to reorder, add click markers, replace screenshots, and redact sensitive areas.
- Export a self-contained HTML guide, print or save as PDF, or back up work as JSON.

## Update an existing installation

Extract the new ZIP into the same folder as your existing extension, replacing the files. Open your extensions page and click **Reload** on OpenGuide. Do not remove the extension if you want to preserve local guides. Review the expanded website access permission when prompted, and reload your work tab before testing.

## Install

1. On this repository page, choose **Code > Download ZIP**, then extract the ZIP to a permanent folder.
2. In Chrome, open `chrome://extensions`. In Edge, open `edge://extensions`.
3. Enable **Developer mode**, then select **Load unpacked**.
4. Select the extracted **OpenGuide** folder (the folder containing manifest.json).
5. Pin OpenGuide to your toolbar from the extensions menu.

## Record browser steps

1. Open the website you want to document.
2. Click the OpenGuide toolbar icon, name your guide, and choose **Start recording**.
3. Confirm the popup says **Live screenshot capture ready** (or shows a limited screenshot-mode warning), then dismiss it and perform the workflow in the same tab. OpenGuide creates a step on mouse-down, captures an image of the tab, and uses the visible button or field label to generate editable instructions. Form changes generate additional steps before the next click; the recorder also collects a pending field edit when you pause or stop. You may opt in to include ordinary entered text. The extension badge displays the step count. Open the popup again to see the screenshot count or any capture warnings.
4. Use the popup to pause, resume, manually capture a screenshot, or select **Stop & edit guide**.
5. Edit each instruction and note. Drag the grip beside a step to move it; use **Collapse all** for a compact list, or the arrow keys when the grip is focused. Collapse an individual step or screenshot without deleting it. Upload replacement screenshots, position click markers, or redact sensitive areas. New captured screenshots automatically trim large, balanced black borders. On existing guides, use **Trim black borders** on one screenshot or **Trim all black borders** to apply the same operation to the whole guide.
6. Export a self-contained HTML guide, use **Print / PDF** and select Save as PDF, or export a JSON backup for continued editing.

To write a guide without recording, click **Open guide library** in the extension popup, then **New**.

You may also open editor.html directly from the extracted folder for manual guide editing without installing the extension. This mode uses browser localStorage, which has a much smaller storage limit and can behave differently with file URLs. The extension is the recommended mode.

## Privacy and limitations

- Recording starts only when requested, for the selected browser tab. No keystroke logging or automatic clipboard collection. By default, form-change instructions omit entered values. You may explicitly opt in to ordinary field values; password and known sensitive fields are excluded. Visible labels and screenshots can still contain private information, so pause before encountering sensitive information and review/redact screenshots before sharing.
- Live capture uses a local video-only tab stream to take still images on each action, without saving video. If the stream is unavailable, OpenGuide reports a warning and uses the browser screenshot API, which is rate-limited. Rendering and navigation can still affect screenshot timing. Screenshots are not guaranteed to capture every transitional state.
- The extension requests access to ordinary websites to handle embedded frames and same-tab navigation across sites. Capture stays restricted to the selected tab while recording is active. Cross-origin embedded frames may be captured without a click marker. Browser-internal pages, browser menus, native dropdown options, and desktop applications are not recorded. Use a recent Chromium-based Chrome or Edge (version 116 or newer).
- Some sites use custom widgets or inaccessible embedded frames; OpenGuide will attempt main-page recording if injection into every frame fails. A limited screenshot warning can appear when browser permissions or video capture are unavailable. The popup counts captured screenshots separately from recorded steps.
- Guide data is saved in browser extension storage only. Removing the extension or clearing browser data can delete guides. Export JSON backups regularly. Data is not encrypted by the app.
- Black-border trimming is conservative: it removes only substantial, nearly solid black bands on opposite edges. It avoids trimming a wholly black screen, thin borders, or most dark-theme content. Existing screenshots are not changed until you choose the trim button. Check existing click markers after trimming; preview and printed/exported guides always include all steps and images, even if they are collapsed in the editor.
- Redaction overwrites pixels in the saved screenshot; old exported files or earlier backups are unaffected.
- Print layout and PDF output are handled by your browser. This is a first version, not an enterprise screen recorder.

## Source

All source files are included. No build command is necessary. Edit the files directly and reload the extension from your browser's extensions page. Released under the MIT license.

## Tests and release notes

See `TESTING.md` for the v0.4.0 test results, optional regression tests, and a quick Chrome/Edge installation smoke test. OpenGuide remains dependency-free to install and use; the optional browser test uses Playwright.
