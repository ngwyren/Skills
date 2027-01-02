# Learn a clip and package it

For when a link or video file arrives with "học", "learn this", "phân tích clip này", or nothing at all after earlier clips were learned. The result is something that can be used again on other material, never only a description.

## 1. Study

1. Open the single post (`/p/<id>/`), not the feed. Read the caption: it often says what the film is for. Do not like, comment, follow or sign in to get a file; tell the person if the author offers one.
2. Paste `scripts/clip_probe.js` into the page. First the whole clip, a frame every 0.25 s in sheets of 24. Then every transition again at 0.04-0.1 s. Then enlarged crops for texture, dot and grid sizes, small text and effect settings.
3. `record()`, then `report()`: tempo, where the strong changes fall, which of them have a sound. If it says `silent`, the site muted the player; run it again.
4. On a studio's website, look for `.json` animations first (`data-lottie-src`, `lottie`). They hold every keyframe, curve and stroke width, which no frame of a video can tell. Easing names and curves often sit in the site's own script. Read the numbers, never copy the drawing.
5. Videos in a Vimeo frame: open `https://player.vimeo.com/video/<id>` in the tab, then sample as usual.
6. For a tutorial, write down the layer order, blend modes and every value, and mark the ones that were not visible.

7. **A template pack or project file (.aep)** tells more than its video. Unpack each one into its own empty folder, open it in After Effects with `scripts/aep_read.jsx`, and read the notes with `scripts/aep_show.py`: keys, influence and speed, effects with their values, expressions. Look at stills too, every half second in one sheet, so that you know what a number looks like. **Go through every scene, not only the main idea of each pack:** list all compositions first, and write beside each one where it went, or that it was left out and why. Keep that table in the result (see `references/ae-kit.md`). "Is that everything?" can then be answered from the table, not from memory. Bought items stay out of the repository: learn how they are built, then write your own.

Ask these of every scene: What is the one thing seen? What does it turn into? What is real 3D, and what is flat pictures in front of a camera? Which material or texture comes back every time?

## 2. Distil

Keep what would still be true with other pictures, words and colours. Three to seven ideas carry a clip; the rest is a table of moves with times. Say what was measured, what is inferred and what was not tested.

Compare with what is already here first. A clip that is 80% like an existing pack adds its new moves to that pack. Two files that say nearly the same make both harder to choose.

## 3. Package

| What the clip teaches | It becomes |
|---|---|
| A whole look: palette, pace, type, scene order | a new pack, `references/<name>.md`, with a row in the table of `SKILL.md` |
| A treatment that lies over any scene | a finish, `references/<name>-finish.md` |
| One scene or effect where only pictures, words, colours and length change | a **template**, `assets/templates/<name>.jsx` |
| A craft that is not about the look of motion (3D modelling, sound, editing, web) | its own skill, or an addition to the skill that covers it |

A clip can give two of these, a pack and the template of its best scene for example.

**A template** builds its composition by itself in After Effects. All that changes is in one block at the top: pictures, words, colours, size, length. It uses only effects that come with After Effects, or falls back to them when a plugin is missing. It starts with placeholders, so it runs before anyone has chosen pictures. It counts as a template only after it has run and its stills have been compared with the clip; until then call it a recipe. Stills are enough for that; render a film only when the person asks for one. Leave out `app.beginUndoGroup` when it builds hundreds of layers and will be run again and again: with it three runs in one session took 15, 28 and 47 seconds, without it 15 and 13. Web or Remotion templates follow the same rule when the person works there.

No logo, picture, person, sentence or file of the author goes into a pack or template. Name the source with a link.

## 4. Finish

1. Update the description in `SKILL.md` with the words the person would use for the new look, in Vietnamese too.
2. In the Skills repo, keep `Tools/skills_vi.json` in step: `en` is the first 12 characters of the SHA-1 of the English description.
3. Run skill-creator's `quick_validate`.
4. Tell the person in a few lines: what the clip teaches, what it became, what to say to use it, and what is not tested.
