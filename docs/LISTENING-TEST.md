# Local blinded A/B listening test

Visit `/listening-test`, select exactly two audio clips and listen in the randomized display order. Their labels and presentation order are randomized for each trial.

The page:

- Randomizes which source file is labelled A or B and which label is presented first for each trial.
- Hides source filenames and source-to-label mappings while collecting preferences.
- Plays local object URLs in the browser; neither audio file is uploaded or stored by this feature.
- Saves the preference, randomized presentation order, timestamp, optional note and hidden source mapping in browser `localStorage`.
- Keeps results hidden until the listener chooses **Reveal source results** after the final trial. Revealing locks the session until the user clears history and starts a new set, reducing feedback bias.
- Exports the summary and records as JSON after reveal. The export contains original filenames so the result can be grouped by source; keep that file private.

No Supabase table or server storage is used. Audio files remain in browser memory as object URLs. Results remain on the current browser/device until exported. The summary is descriptive and does not establish statistical significance or prove model parity. Use the exact same script for both files in each comparison and run multiple randomized trials.
