# Personal-Website

Welcome to the official website of Rainier Pearson Saputra, a space where I share my work, ideas, and personal journey.

## Usage

Check out this site live at: [Live Site](https://rainier-ps.github.io/)!

## CV

- The hero **CV** button downloads `files/Rainier-Pearson-Saputra-CV.pdf`.
- The terminal also serves the CV at `~/cv`. Run `open cv` or `cat cv` to open it.
- The CV editor is hidden at `/cv/`. It is not linked from the site, has `noindex`, and is blocked in `robots.txt`.
- The editor stores drafts in `localStorage`, so changes stay in your local browser until you export them.
- CV content lives in `data/cv-data.js`. The default headshot lives in `data/photo-default.js`.
- To publish edits:
  1. Open `/cv/` in a browser.
  2. Edit the CV.
  3. Choose **Export → PDF document (.pdf)** and save the file as `files/Rainier-Pearson-Saputra-CV.pdf`.
  4. Choose **Export → Data file (.js)** and save the file as `data/cv-data.js`.
  5. Commit and push both files.
- If you rename the editor folder, update the path in `robots.txt` and `docs/architecture.md`.
