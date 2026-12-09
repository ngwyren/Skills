# Skills

Personal Claude Code skills, synced between machines.

Skills from [affaan-m/ECC](https://github.com/affaan-m/ECC), [arjun988/blender-skills](https://github.com/arjun988/blender-skills), [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman), [mattpocock/skills](https://github.com/mattpocock/skills), [motiondivision/ai-kit](https://github.com/motiondivision/ai-kit), [remotion-dev/skills](https://github.com/remotion-dev/skills), [anthropics/skills](https://github.com/anthropics/skills), [tt-a1i/archify](https://github.com/tt-a1i/archify), and [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) (the `motion` skill needs the Motion MCP server, see `.motion-ai-kit-source`). Each source has a `.<name>-source` note, and its license file at the repo root or inside each skill folder when the source ships one.

**Archify** (`archify`, `archify-pr`): draws diagrams. Describe a system, paste Mermaid, or point it at a real codebase, and it produces one standalone HTML file you can open in any browser, explore, switch between dark and light, and export as an image, SVG or video. It covers ten diagram types: architecture, workflow, sequence, data flow, lifecycle, ERD, class, tree, timeline and waterfall. It can also analyse a repository's architecture and turn a long answer into a one-page explainer. `archify-pr` explains a branch change or pull request with diagrams. Both need Node.js 18 or newer on the machine; see `.archify-source`.

**UI/UX Pro Max** (`ui-ux-pro-max`): searchable design data on the machine (styles, colour palettes by kind of product, font pairings, UX guidelines, chart types and rules for 23 stacks), with a Python script that answers a query or puts together a whole design system. Needs Python 3; see `.ui-ux-pro-max-source`.

Own skills, written for this repo: `nested-radius`, `scrollable-tabs`, `folder-tabs`, `app-shell`, `pill-buttons` (UI details based on Ariakit's public design posts; see `.own-skills-source`).

## Set up on another machine

Two steps, once per machine. After that the skills update themselves every time a Claude session starts.

**1. Clone the repo as the personal skills folder**

```bash
git clone https://github.com/ngwyren/Skills.git ~/.claude/skills
```

If `~/.claude/skills` already exists, move it aside first.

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
            "command": "GIT_TERMINAL_PROMPT=0 git -C \"$HOME/.claude/skills\" pull --ff-only -q 2>/dev/null || true",
            "timeout": 30,
            "async": true
          }
        ]
      }
    ]
  }
}
```

The command is written for macOS, Linux, and Windows with Git Bash. On Windows without Git Bash, hooks run in PowerShell, so use `git -C "$HOME\.claude\skills" pull --ff-only -q` instead.

## How syncing works

- Each machine pulls from this repo when a session starts, so new skills show up in the next session.
- To publish a change, commit and push from the machine where it was made:

```bash
git -C ~/.claude/skills add -A && git -C ~/.claude/skills commit -m "Update skills" && git -C ~/.claude/skills push
```

- The pull is fast-forward only. If two machines changed the same files before syncing, it stops without merging and the conflict has to be resolved by hand.

## Obsidian notes

`tools/build_obsidian_notes.py` writes every skill into an Obsidian vault, so Graph view shows the skills as a network. Each skill gets a note with its description, group, the 3 closest skills and the full SKILL.md; each source gets a group note; `Tất cả skill` is the index. Notes go to `<vault>/Skills`, which the script rewrites on each run. It also sets the Graph view look (black sky, electric-blue links and skills, white group notes; CSS snippet `skill-graph`), and writes `<vault>/Skills/skill-network.html`: the same skills as a 3D network of neurons on a white page, built from the template `tools/skill_network.html`. Each group forms its own cluster and related skills are wired together. The index note links to it. Open it in a browser: the network keeps turning slowly; move round it as in Blender: drag with the middle button to rotate, add Shift to move it and Ctrl to zoom, or scroll to zoom; the left button only clicks, and a double click, or a double right-click, goes back to the starting view. On a touchpad, swipe with two fingers or click and drag to rotate, add Shift to move, and pinch to zoom; a double tap, with one finger or two, resets the view, and so does a double tap with three fingers where the system sends a three-finger tap as a middle click (a Mac alone does not). The page tells a mouse from a touchpad by how the wheel events arrive. The sessions panel and the search bar are liquid glass, in the manner of Apple's: the network shows through them, blurred and brightened, under a thin bright rim. Click a skill to fly in close, read what it does and open its note in Obsidian; the skill you picked is drawn in the colour of the session using it, or in ink when none is. Click a group name, or search for it, to see just that group. A skill added since the page was last open is born on it: the view turns to it, its dot grows in ink, its links draw out one by one to the skills closest to it, and it is named "new" for a few seconds. The page is in English, and a skill's description shows in Vietnamese, from `tools/skills_vi.json`. A skill added later shows its English description until a translation is added there; the script lists the ones without one.

```bash
uv run --with pyyaml python tools/build_obsidian_notes.py "<path to vault>"
uv run --with pyyaml python tools/build_obsidian_notes.py "<path to vault>" --group-colours   # a colour per group in Graph view
```

`tools/skill_live.py` serves the same page with what the Claude Code sessions on this machine are doing. A skill a working session has taken up (the Skill tool, `/name`, or reading or editing a file in the skill's folder) takes that session's colour, with a fine ring round it that grows and shrinks while it runs, and works like a neuron: every step the session takes (a tool call) fires it, and impulses run along its lines to the skills closest to it, which take the colour for a moment as one arrives. A skill counts for as long as it stays in the session's context: once Claude Code sums the context up (compacts it), only the skills it loads again still count, so a session forked from another starts with what the other had in its context then. Each time a session starts working it draws a new colour at random and keeps it until that run ends; its row in the panel, its skills, its lines and its impulses all share it, so you can tell at a glance which session is using which skill. A skill you pick opens on a glass card beside it, joined to its dot by a thin leader; light in the colour of the session using the skill (ink when none is) travels round the card's rim in a few pockets that swell and thin as they go, and a wave of it runs once round as the card opens. The card opens the way the cards on gob.uixninja.com do: it draws in a little, a soft-fronted wave runs across it from the dot's side to show it, it swells as the front passes and settles with a small bounce, and sparks of its colour fly off its edges; closing runs the wave back towards the dot. Every other skill stays grey. A panel lists only the sessions that are running, with the tool each one is running and the skills it has taken up; a cloud session shows from a message the app gets from it (it hears from one once it has been opened there) until the app sees its turn end, or nothing has come from it for half an hour, though its steps are not on this machine. The panel folds down to its title bar. Nothing on the page is made up: with no server, or no session at work, it stays grey and still. The server only reads files Claude Code and the desktop app keep (`~/.claude/sessions`, the session transcripts, the app's own list of its sessions and the notes its web storage keeps on cloud sessions), writes nothing but its log and what it has worked out about cloud sessions' turns, both in the temp folder, needs nothing beyond Python, and listens on 127.0.0.1 for its own page only. Opening the page from the file switches to the live copy as soon as the server runs. The live page reconnects by itself when the server comes back, and reloads itself, keeping the view, when the page is rebuilt.

```bash
uv run --no-project python tools/skill_live.py "<path to vault>"            # http://127.0.0.1:8742/, Ctrl+C to stop
uv run --no-project python tools/skill_live.py "<path to vault>" --detach   # the same in the background
uv run --no-project python tools/skill_live.py --stop
```

Obsidian keeps graph settings in memory and writes them back, so close Graph view before running the script, then run **Reload app without saving** from the command palette to load the new look. A skill from a source the script does not know yet lands in the `Khác` group: add a rule for its commit in `group_of()`.
