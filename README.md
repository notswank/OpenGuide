# OpenGuide

OpenGuide is a lightweight, local-first, open-source guide creation tool for Chrome and Microsoft Edge. It is written with plain HTML, CSS and JavaScript and has no server, account, dependencies, or paid service.

## Features

- Record browser clicks as guide steps and attempt to capture screenshots.
- Edit instructions and notes, reorder steps, add click markers, replace screenshots, and redact sensitive areas.
- Export a self-contained HTML guide, print or save as PDF, or back up your work as JSON.

## Install

1. On this repository page, choose **Code > Download ZIP**, then extract the ZIP to a permanent folder.
2. In Chrome, open `chrome://extensions`. In Edge, open `edge://extensions`.
3. Enable **Developer mode**, then select **Load unpacked**.
4. Select the extracted **OpenGuide** folder (the folder containing manifest.json).
5. Pin OpenGuide to your toolbar from the extensions menu.

## Record browser steps

1. Open the website you want to document.
2. Click the OpenGuide toolbar icon, name your guide, and choose **Start recording**.
3. Perform the workflow in the same tab. OpenGuide creates a step for each click and attempts to capture a screenshot.
4. Use the popup to pause, resume, manually capture a screenshot, or select **Stop & edit guide**.
5. Edit each instruction and note, rearrange the steps, upload replacement screenshots, position click markers, or redact sensitive areas.
6. Export a self-contained HTML guide, use **Print / PDF** and select Save as PDF, or export a JSON backup for continued editing.

To write a guide without recording, click **Open guide library** in the extension popup, then **New**.

You may also open editor.html directly from the extracted folder for manual guide editing without installing the extension. This mode uses browser localStorage, which has a much smaller storage limit and can behave differently with file URLs. The extension is the recommended mode.

## Privacy and limitations

- Recording starts only when requested, for the selected browser tab. No keystrokes, typed form values, or clipboard contents are collected automatically. Visible labels and screenshots can still contain private information, so pause before encountering sensitive information and review/redact screenshots before sharing.
- Screenshots are attempted around the time of each click. Navigation, rendering, and API rate limits may cause delayed or missing screenshots; you can replace them manually. Very rapid clicks may create text-only steps.
- The browser's temporary activeTab permission restricts recording to the selected web page and same-origin navigation. Cross-origin navigation can pause recording; stop and start a new guide if necessary. Browser-internal pages, desktop applications, and cross-origin iframes are not recorded.
- Guide data is saved in browser extension storage only. Removing the extension or clearing browser data can delete guides. Export JSON backups regularly. Data is not encrypted by the app.
- Redaction overwrites pixels in the saved screenshot; old exported files or earlier backups are unaffected.
- Print layout and PDF output are handled by your browser. This is a first version, not an enterprise screen recorder.

## Source

All source files are included. No build command is necessary. Edit the files directly and reload the extension from your browser's extensions page. Released under the MIT license.
