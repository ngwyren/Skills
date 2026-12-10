# The skill network page

`tools/build_obsidian_notes.py` puts these files together into one self-contained page,
`<vault>/Skills/skill-network.html`, and fills in the skill data. `tools/skill_live.py` serves that page with the
Claude sessions' activity.

- `page.html`: the markup. The line `/*@include style.css*/` is replaced by `style.css`, and `/*@include js/*/`
  by every file in `js/`, in the order of their names.
- `style.css`: the look: theme colours, the glass panes, the card, the search, the tip and the chip.
- `js/`: the script, in parts. The parts share one scope (one function wraps them all, in `page.html`), so a part
  can use what an earlier part defines, and the number in front of each name is the order the page runs them in.

| Part | What it holds |
|---|---|
| `01-core` | Constants every part uses: the field of view, the turn, the fonts, `clamp`, number formatting |
| `02-data` | The skills, groups and links from the data, their neighbours, the theme's palette and the links to the notes |
| `03-state` | The canvas, the camera, what is selected, and snapping a pane to device pixels (`onGrid`) |
| `04-layout` | The 3D force layout, one cluster per group, kept between visits |
| `05-geometry` | Group centres, the links' curves, resizing, the sky, and the projection from 3D to the screen |
| `06-frame` | A frame: which skills are lit, a new skill being born, and `draw()` |
| `07-wiring` | The links, the sessions' threads, the packets of light and the dots |
| `08-labels` | The names: drawn once as images so they move smoothly, and placed each frame |
| `09-card-place` | Where the skill card sits beside its dot, and its colour |
| `10-glass-shader` | `makeRim`: the WebGL light in a glass pane's rim and the front that reveals it |
| `11-pane-pictures` | Pictures of a pane's contents for the shader, and the hand-over to the page's own text |
| `12-card-wave` | How the skill card opens, changes and closes |
| `13-pane-pops` | `makePop`: the search list, the tip over a dot and the group chip, and pixel snapping |
| `14-sessions-feed` | The Claude sessions from `skill_live.py`: which skills are in use, and the sessions list |
| `15-camera` | The view: flying to a skill or a group, and back |
| `16-pointer` | Picking a dot or a name under the pointer, hovering and clicking |
| `17-skill-card` | The opened skill: its card's text and related skills; selecting a skill or a group, resetting the view |
| `18-search` | Searching skills and groups, and the list of matches |
| `19-navigation` | Rotating, moving and zooming with a mouse or a touchpad |
| `20-theme` | The light and dark themes, remembered between visits |
| `21-sessions-panel` | Folding and unfolding the sessions panel |
| `22-controls` | The card's buttons and the keyboard |
| `23-start` | Resizing, restoring the view after a rebuild, and starting the page |

To see a change, run the build again; a page served by `skill_live.py` reloads itself.
