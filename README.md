# Skills

Personal Claude Code skills, synced between machines.

Skills from [affaan-m/ECC](https://github.com/affaan-m/ECC), [arjun988/blender-skills](https://github.com/arjun988/blender-skills), [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman), [mattpocock/skills](https://github.com/mattpocock/skills), [motiondivision/ai-kit](https://github.com/motiondivision/ai-kit), [remotion-dev/skills](https://github.com/remotion-dev/skills), [anthropics/skills](https://github.com/anthropics/skills), and [tt-a1i/archify](https://github.com/tt-a1i/archify) (the `motion` skill needs the Motion MCP server, see `.motion-ai-kit-source`). Each source has a `.<name>-source` note, and its license file at the repo root or inside each skill folder when the source ships one.

**Archify** (`archify`, `archify-pr`): draws diagrams. Describe a system, paste Mermaid, or point it at a real codebase, and it produces one standalone HTML file you can open in any browser, explore, switch between dark and light, and export as an image, SVG or video. It covers ten diagram types: architecture, workflow, sequence, data flow, lifecycle, ERD, class, tree, timeline and waterfall. It can also analyse a repository's architecture and turn a long answer into a one-page explainer. `archify-pr` explains a branch change or pull request with diagrams. Both need Node.js 18 or newer on the machine; see `.archify-source`.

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

`tools/build_obsidian_notes.py` writes every skill into an Obsidian vault, so Graph view shows the skills as a network. Each skill gets a note with its description, group, the 3 closest skills and the full SKILL.md; each source gets a group note; `Tất cả skill` is the index. Notes go to `<vault>/Skills`, which the script rewrites on each run. It also sets the Graph view look (black sky, electric-blue links and skills, white group notes; CSS snippet `skill-graph`), and writes `<vault>/Skills/skill-network.html`: the same skills as a 3D network of neurons, drawn in black on white, built from the template `tools/skill_network.html`. Each group forms its own cluster, related skills are wired together, and nerve pulses run along the wires. The index note links to it. Open it in a browser: the network keeps turning slowly; drag to rotate it, right-drag to move it, scroll to zoom. Click a skill to fly in close, see it and open its note in Obsidian, or pick two skills to see the chain of related skills between them.

```bash
uv run --with pyyaml python tools/build_obsidian_notes.py "<path to vault>"
uv run --with pyyaml python tools/build_obsidian_notes.py "<path to vault>" --group-colours   # a colour per group in Graph view
```

Obsidian keeps graph settings in memory and writes them back, so close Graph view before running the script, then run **Reload app without saving** from the command palette to load the new look. A skill from a source the script does not know yet lands in the `Khác` group: add a rule for its commit in `group_of()`.
