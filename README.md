# WeRead Reading Tools

Tools for turning reading highlights into reusable portfolio material.

## Projects

- `weread-why-highlight-extension`: Chrome/Edge extension for WeRead web. It appears near the WeRead highlight menu, records why a sentence was highlighted, supports tags, record types, voice input, and export.
- `global-why-capture-test`: Minimal Windows tester for non-web reading apps. It listens for `Alt+Shift+Y`, tries to copy the selected text, and saves a local note.

## Privacy

This repository intentionally excludes private reading exports, resume files, EPUB extracts, local notes, cookies, tokens, and service profiles. The root `.gitignore` is default-deny so only the public tool folders are tracked.

## Local Notes

The desktop tester writes notes to `global-why-capture-test/notes.json`; that file is ignored and should stay local.
