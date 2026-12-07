# Skills

Personal Claude Code skills, synced between machines.

Skills from [affaan-m/ECC](https://github.com/affaan-m/ECC), [arjun988/blender-skills](https://github.com/arjun988/blender-skills), [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman), [mattpocock/skills](https://github.com/mattpocock/skills), [motiondivision/ai-kit](https://github.com/motiondivision/ai-kit), [remotion-dev/skills](https://github.com/remotion-dev/skills), and [anthropics/skills](https://github.com/anthropics/skills) (the `motion` skill needs the Motion MCP server, see `.motion-ai-kit-source`). Each source has a `.<name>-source` note, and its license file at the repo root or inside each skill folder when the source ships one.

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

`tools/build_obsidian_notes.py` writes every skill into an Obsidian vault, so Graph view shows the skills as a network coloured by source. Each skill gets a note with its description, group, the 3 closest skills and the full SKILL.md; each source gets a group note; `Tất cả skill` is the index. Notes go to `<vault>/Skills`, which the script deletes and rewrites on each run.

```bash
uv run --with pyyaml python tools/build_obsidian_notes.py "<path to vault>"
```

Obsidian keeps graph settings in memory and writes them back, so close Graph view before running the script, then run **Reload app without saving** from the command palette to load the group colours. A skill from a source the script does not know yet lands in the `Khác` group: add a rule for its commit in `group_of()`.
