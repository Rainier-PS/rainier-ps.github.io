# Rainier CV Editor

A single-page CV workspace with structured content forms and direct editing on the live A4 preview.

## Use
1. Keep `index.html`, `studio.css`, `studio.js`, and `export-formats.js` in this folder. CV content is in `../data/cv-data.js` and the default headshot is in `../data/photo-default.js`.
2. Open `index.html` in a modern browser, or visit `/cv/` on the live site. This editor path is unlisted, has `noindex`, and is blocked in `robots.txt`.
3. Use **Content** to edit your CV through structured form fields. Add, remove, and reorder entries there.
4. Use **Layout** for precise sliders: header layout (name/photo split and header-to-content gap), page layout, all four page margins independently, section styling, typography, **Main column spacing**, and **Side column spacing**. Each slider has its own reset control. Main and side column spacing are independent. The header height follows its content, so the header-to-content gap stays exact when the name wraps to two rows or the font size changes. Side entry spacing also controls the gap between skill and award list points.
5. Drag the vertical guide between the main and side columns to change their split. Drag the guide in the header to balance your name/headline against the profile photo. Click the photo box in the header to upload a headshot; the image is stored in your browser and included in exports. Until you upload one, the default headshot from `data/photo-default.js` shows. The contact lines show in a **Contact** section at the bottom of the right column, below Languages. Hover the space below the header and drag the horizontal line to adjust the gap between the header and the content.
6. Hover near the bottom of a section and drag its horizontal guide to change section spacing. Guides in the main column change only main column spacing; guides in the side column change only side column spacing. These guides are editor-only and are not printed.
7. Click text in the preview to edit it directly. Select any word or letter and use the formatting toolbar like a normal text editor: font family, font size (type a value, use − / +, or pick a common size), bold, italic, underline, text color, highlight color, an alignment button with a small arrow menu for left, center, right, and justify, links, and clear formatting. Each change applies only to the selected text.
8. Use the **Editing on / Editing off** button in the top bar, next to Reset and Export, to lock or unlock direct preview editing. Use the Undo and Redo buttons in the top bar, or press Ctrl+Z and Ctrl+Y (Ctrl+Shift+Z also redoes), to step back and forward through edits, formatting, and layout changes.
9. Changes autosave locally in the browser after each edit and undo/redo. The last item in the **Export** menu, **Data file (.js)**, downloads `CV-Data_<Full Name>.js`. This file holds the CV content, the edited text, your layout and formatting, and the photo. It holds the CV content, the edited text, the layout and formatting, and the photo. To load it again, rename the file to `cv-data.js` and put it in `data/cv-data.js`. The next page load takes the content, the text edits and the layout from that file. To publish the CV PDF, save the PDF export over `files/Rainier-Pearson-Saputra-CV.pdf`.
10. Open **Export** to save the CV as PDF (print dialog), Word (`.docx`), Word 97 (`.doc`), OpenDocument Text (`.odt`), Rich text (`.rtf`), standalone HTML (`.html`), e-book (`.epub`), Markdown (`.md`), or plain text (`.txt`). Word, OpenDocument and Rich text keep your column split, section order, bold/italic/underline, colors, font sizes and heading colors. The photo shows in PDF, HTML and EPUB. PDF and print use the same two-column layout and colors as the preview. Every file is named `CV_<Full Name>`, using the name in the header. The page title follows the same name, so the PDF print dialog suggests `CV_<Full Name>` too.
11. The **Reset** menu has three choices: **Reset everything** (content, formatting and the saved draft), **Reset formatting only** (layout and text formatting go back to the defaults, your text stays), and **Reset content only** (text goes back to the original CV, your layout stays).

## Phone, tablet and desktop
- The preview always fits the screen width. On wide screens the page shows at full A4 size. On small screens it scales down, and you can pinch to zoom the browser.
- Below 900px wide, the Layout and Content panel opens as a sheet from the bottom, so the top of the preview stays visible. On a first visit on a small screen the panel starts hidden. Use **Show panel** to open it and **Hide panel** to close it.
- On very small screens the top bar is one row you can swipe sideways, and the buttons are larger for touch.

## Accessibility
- Every control has a name for screen readers. Icon-only buttons use their tooltip text as the name.
- The Layout and Content tabs are real tabs. Use the Left and Right arrow keys to switch them.
- Section order rows can be moved with the mouse or with the Up and Down arrow keys.
- A skip link jumps straight to the CV. A hidden status line reads out errors and reset results.
- Focus outlines are visible. Text colors meet WCAG AA contrast on their backgrounds. Motion is reduced when the system asks for less motion.

## Performance and energy
- The app is plain HTML, CSS and JavaScript. It has no libraries, no trackers, no analytics and no web fonts, so there are no extra network requests.
- Each file is static and can be cached. Fonts come from the device.
- Slider changes are grouped into one repaint per frame. Saving to the browser draft waits for the slider release.

## Notes
- Default type sizes: name 27 pt bold; headline 11 pt normal; section headings 9 pt bold; entry titles 11 pt; dates 9 pt normal; descriptions 10 pt normal; side-column skills, awards, and languages 9 pt.
- The Content form and direct preview editing update the same local draft.
- Layout sliders and draggable guides stay synchronized.
- Local drafts are not synced across devices or automatically published to your website. Export the data file and the PDF, replace the public files, and push to deploy.
