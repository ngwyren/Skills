# Skills

Personal Claude Code skills, synced between machines.

Skills from [affaan-m/ECC](https://github.com/affaan-m/ECC), [arjun988/blender-skills](https://github.com/arjun988/blender-skills), [TiElixir/blender-anything](https://github.com/TiElixir/blender-anything), [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman), [mattpocock/skills](https://github.com/mattpocock/skills), [motiondivision/ai-kit](https://github.com/motiondivision/ai-kit), [remotion-dev/skills](https://github.com/remotion-dev/skills), [anthropics/skills](https://github.com/anthropics/skills), [tt-a1i/archify](https://github.com/tt-a1i/archify), and [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) (the `motion` skill needs the Motion MCP server, see `.motion-ai-kit-source`). Each source has a `.<name>-source` note, and its license file at the repo root or inside each skill folder when the source ships one.

**Archify** (`archify`, `archify-pr`): draws diagrams. Describe a system, paste Mermaid, or point it at a real codebase, and it produces one standalone HTML file you can open in any browser, explore, switch between dark and light, and export as an image, SVG or video. It covers ten diagram types: architecture, workflow, sequence, data flow, lifecycle, ERD, class, tree, timeline and waterfall. It can also analyse a repository's architecture and turn a long answer into a one-page explainer. `archify-pr` explains a branch change or pull request with diagrams. Both need Node.js 18 or newer on the machine; see `.archify-source`.

**UI/UX Pro Max** (`ui-ux-pro-max`): searchable design data on the machine (styles, colour palettes by kind of product, font pairings, UX guidelines, chart types and rules for 23 stacks), with a Python script that answers a query or puts together a whole design system. Needs Python 3; see `.ui-ux-pro-max-source`.

**Blender Anything** (`blender-anything`): rebuilds a real place in Blender from a phone video, at real size. It solves the camera from marked points, measures the scene, builds it, matches the light and compares the renders with the video, and it labels every object as measured, estimated or guessed. Needs Blender 5, FFmpeg (with ffprobe) and Python 3.10 or newer; see `.blender-anything-source`.

Own skills, written for this repo: `nested-radius`, `scrollable-tabs`, `folder-tabs`, `app-shell`, `pill-buttons` (UI details based on Ariakit's public design posts), `motion-curves` (easing curves, carried between After Effects, the web, Remotion, Lottie and Blender), `motion-reel-styles` (five motion looks for reels, brand videos and kinetic type, a CRT finish, and two After Effects scripts that build a type film and a kit of 46 scenes, measured from public work and bought templates), `brand-identity` (brand identity from the core idea to logo, type, colour, packaging and a brand guide, in Vietnamese, with a colour checker that needs Python 3), and `ae-motion-tools` (the Flow curves and Motion Tools Pro buttons in After Effects, and a script that does the same jobs); see `.own-skills-source`.

## How the folder is laid out

Each skill sits in the folder of its group: `Blender/blender-anything/SKILL.md`, `ECC/…`, `Web Design/…`. A group whose
name matches one of its skills ends in ` Skills` (`Caveman Skills/caveman`), because the Mac's disk does not tell
`Caveman` from `caveman`. Shared files stay with their group (`Blender/references`), and each group keeps its licence.

Claude Code looks for skills one level down only (`~/.claude/skills/<name>/SKILL.md`), and an entry there may be a link.
So `~/.claude/skills` is a folder of links, one per skill, written by `Tools/link_skills.py`. A newly installed skill can
sit at the top until it gets a group folder; it is linked too.

## Set up on another machine

Two steps, once per machine. After that the skills update themselves every time a Claude session starts.

**1. Clone the repo and link the skills**

```bash
git clone https://github.com/ngwyren/Skill.git ~/Documents/Claude/Skill
python3 ~/Documents/Claude/Skill/Tools/link_skills.py
```

If `~/.claude/skills` is a real folder of other skills, they are left as they are; only links are written.

**2. Add the auto-update hook**

Merge this into `~/.claude/settings.json` (keep whatever is already there):

```json
{
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "GIT_TERMINAL_PROMPT=0 git -C \"$HOME/Documents/Claude/Skill\" pull --ff-only -q 2>/dev/null; python3 \"$HOME/Documents/Claude/Skill/Tools/link_skills.py\" >/dev/null 2>&1 || true",
            "timeout": 30,
            "async": true
          }
        ]
      }
    ]
  }
}
```

The command is written for macOS, Linux, and Windows with Git Bash.

## How syncing works

- Each machine pulls from this repo when a session starts and links any new skill, so it shows up in the next session.
- To publish a change, commit and push from the machine where it was made:

```bash
git -C ~/Documents/Claude/Skill add -A && git -C ~/Documents/Claude/Skill commit -m "Update skills" && git -C ~/Documents/Claude/Skill push
```

- The pull is fast-forward only. If two machines changed the same files before syncing, it stops without merging and the conflict has to be resolved by hand.

## Obsidian notes

`Tools/build_obsidian_notes.py` writes every skill into an Obsidian vault, so Graph view shows the skills as a network. Each skill gets a note with its description, group, the 3 closest skills and the full SKILL.md; each source gets a group note; `Tất cả skill` is the index. Notes go to `<vault>/Skills`, which the script rewrites on each run. It also sets the Graph view look (black sky, electric-blue links and skills, white group notes; CSS snippet `skill-graph`), and writes `<vault>/Skills/skill-network.html`: the same skills as a 3D network of neurons on a white page, put together from `Tools/skill_network/` (a page shell, its style and its script in numbered parts; see the README there). Each group forms its own cluster and related skills are wired together. The index note links to it. Open it in a browser: the network keeps turning slowly; move round it as in Blender: drag with the left or middle button to rotate, add Shift to move it and Ctrl to zoom, drag with the right button to move it, or scroll to zoom; a left click without dragging selects, and a double click, or a double right-click, goes back to the starting view. On a touchpad, swipe with two fingers or click and drag to rotate, add Shift to move, and pinch to zoom; a double tap, with one finger or two, resets the view, and so does a double tap with three fingers where the system sends a three-finger tap as a middle click (a Mac alone does not). The page tells a mouse from a touchpad by how the wheel events arrive. The sessions panel and the search bar are liquid glass, in the manner of Apple's: the network shows through them, blurred and brightened, under a thin bright rim, with no outline outside it, round which a few pockets of light travel in ink, as on the skill card; so are the list of matches under the search bar, the tip naming a dot, the chip of a group shown on its own and the theme switch. Near the rim the glass bends what lies behind it like a lens; the bend grows from nothing at the rim and dies away before the middle, so a dot, a line or a name sliding in under the glass stretches a little as it crosses the rim and settles, and never vanishes, doubles or jumps. Where the browser can draw them, the panels' and the card's corners bend in gradually, as an iPhone's do (a squircle), rather than as quarter circles; the search bar keeps its round ends. Its rim darkens gradually as it takes the focus, and its list of matches comes as a skill card does as you type, its front from the side the words start on, and goes the same way when you leave it, taking with it what it showed; matches that change while it is open show at once. Without a GPU the list rolls out from under the bar and back up; no list on the page shows a scroll bar, though each still scrolls. Click a skill to fly in close, read what it does and open its note in Obsidian; the skill you picked is drawn in the colour of the session using it, or in ink when none is. Click a group name, or search for it, to see just that group; its name comes up on a glass chip at the top as a card does, and another group's name comes in over it. A skill added since the page was last open is born on it: the view turns to it, its dot grows in ink, its links draw out one by one to the skills closest to it, and it is named "mới" for a few seconds. A skill's name comes up on a glass tip over its dot as a card does once the pointer rests on the dot for a moment, so sweeping the pointer across the network shows none; moving on to the next dot, even across a small gap, the next name comes into focus in its place at once; without a GPU it pops up out of the dot like a bubble. A round switch beside the search bar, at the top right, turns the page dark, with light and ink swapped and each session keeping its colour; the new theme opens out from the switch in a circle, and the page remembers it. The page is in Vietnamese, skill names as they are, and a skill's description shows in Vietnamese too, from `Tools/skills_vi.json`. A skill added later shows its English description until a translation is added there; the script lists the ones without one.

```bash
uv run --with pyyaml python Tools/build_obsidian_notes.py "<path to vault>"
uv run --with pyyaml python Tools/build_obsidian_notes.py "<path to vault>" --group-colours   # a colour per group in Graph view
```

`Tools/skill_live.py` serves the same page with what the Claude Code sessions on this machine are doing. A skill a working session has taken up (the Skill tool, `/name`, or reading or editing a file in the skill's folder) takes that session's colour, with a fine ring round it that grows and shrinks while it runs, and works like a neuron: every step the session takes (a tool call) fires it, and impulses run along its lines to the skills closest to it, which take the colour for a moment as one arrives. While it runs, its lines to the skills closest to it, and the arcs of its session's path, are lit faintly in that colour, and packets of light keep running out along them, as along the cables on gob.uixninja.com. Each packet is a small head, white-hot on the dark theme and deeper on the light one, with a tail fading behind it. Every line has its own pace and its own pause between packets, and a longer line takes longer. Each step's impulse is a brighter packet of the same kind. The light comes out of one dot and sinks into the other, and the skill it reaches flashes in its colour for a moment; no idle line carries any. A skill the session took up in the turn it is on shows in full; one it only keeps in its context from an earlier turn shows dimmer and still, with no ring and no light running out of it, and its chip in the panel is outlined in the session's colour instead of filled. A skill counts for as long as it stays in the session's context: once Claude Code sums the context up (compacts it), only the skills it loads again still count, so a session forked from another starts with what the other had in its context then. Each time a session starts working it draws a new colour at random and keeps it until that run ends; its row in the panel, its skills, its lines and its impulses all share it, so you can tell at a glance which session is using which skill. A skill you pick opens on a glass card beside it, joined to its dot by a thin leader. The card goes to whichever side of its dot has more room on the screen and keeps to it while it fits there, clear of the screen's edges and the sessions panel; when a smaller window, the browser's zoom or the turning network leaves it no room there but room on the other side, it slides across in under half a second. Light in the colour of the session using the skill (ink when none is) travels evenly round the card's rim in a few pockets that swell and thin as they go. The card opens and closes the way the cable cards on gob.uixninja.com do, matched to them frame by frame and played slower (opening and changing skills 2.1 times, closing 1.4 times): the glass fades in over 170 ms while a front crosses the card from the dot's side in 630 ms, fast at first and bowed like a D, as the rows near the top and bottom edges run a little late; a band of frosted light rides the front, the rim flares where it crosses, and the band fades from halfway across, so it only ever comes in and is gone before the far side; behind the front the card's contents come into focus, split into their colours for a moment as through a lens and sharp half a card's width back. At 690 ms the page's own copy takes over. Closing, the close button fades and the light gathers in the rim for 180 ms; then the front comes back from past the far side, slowly at first and with its ends leading, the contents going out of focus ahead of it, and the glass fades in the last 90 ms, so the card is gone at 550 ms. Picking another skill brings the new contents in over the old ones in one pass, the same way: the old ones go out of focus just ahead of the front, and nothing goes back out first. The GPU draws all of this from a picture of the card's contents, so the card itself never moves or resizes, and the picture is only taken again when the contents really change. Every other skill stays grey. A panel lists only the sessions that are running, with the tool each one is running and the skills it has taken up; a cloud session shows too: while the desktop app on this machine has it open, with its steps and the skills it takes up, just as a session on this machine does, since the app's web cache keeps the stream of its events as they come in (only what came since the app opened it); otherwise from a message the app gets from it until the app sees its turn end, or nothing has come from it for half an hour. The panel folds down to its title bar, a pill with round ends like the search bar, with its button a circle in the end. It comes out of the bar and goes back into it as a skill card comes and goes: opening, its glass grows out of the bar in a moment while a front of light crosses it from the button's side and the list comes into focus behind the front; folding, the light gathers in the rim, the front goes back the way it came with the list going out of focus ahead of it, and the glass draws up into the bar as its corners round off and the arrow turns. Nothing in the list moves meanwhile. Without a GPU, or with less motion wanted, the list rolls up into the bar and out again. While a pane opens or shuts, the bend of its glass eases out and comes back once it rests, so nothing seen through its edges shakes. The glass has no bright patch following the pointer. Open, it is as long as its list of sessions, down to the foot of the window at most. A click on its button, the theme switch or the group chip's close leaves no focus ring behind and doesn't catch the next key. Nothing on the page is made up: with no server, or no session at work, it stays grey and still. The server only reads files Claude Code and the desktop app keep (`~/.claude/sessions`, the session transcripts, the app's own list of its sessions, the notes its web storage keeps on cloud sessions and the cloud sessions' event streams in its web cache), writes nothing but its log and what it has worked out about cloud sessions' turns, both in the temp folder, needs nothing beyond Python, and listens on 127.0.0.1 for its own page only. Opening the page from the file switches to the live copy as soon as the server runs. The copy on GitHub Pages is open to anyone, so it reaches for the live server only in a browser that let it before, or when **Kết nối với máy này** in the sessions panel is pressed: otherwise every visitor was asked for access to their own network. On a phone an opened skill's card sits at the foot of the screen and the network moves up above it. The live page reconnects by itself when the server comes back, and reloads itself, keeping the view, when the page is rebuilt.

```bash
uv run --no-project python Tools/skill_live.py "<path to vault>"            # http://127.0.0.1:8742/, Ctrl+C to stop
uv run --no-project python Tools/skill_live.py "<path to vault>" --detach   # the same in the background
uv run --no-project python Tools/skill_live.py --stop
```

Obsidian keeps graph settings in memory and writes them back, so close Graph view before running the script, then run **Reload app without saving** from the command palette to load the new look. A skill from a source the script does not know yet lands in the `Khác` group: add a rule for its commit in `group_of()`.
