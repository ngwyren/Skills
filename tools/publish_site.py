"""Publish the skill network to GitHub Pages: build it for the web and put it on the gh-pages branch.

    python3 tools/publish_site.py

The page goes up at https://<owner>.github.io/<repository>/ (GitHub Pages serves the gh-pages branch). It is built
with build_obsidian_notes.py --site, so it carries no paths on this machine; the Claude sessions show live only in
the copy that tools/skill_live.py serves on this Mac. The gh-pages branch holds only the page, and each run replaces
it, so its history is one commit: the build of the commit of main it was made from.
"""
import os
import shutil
import subprocess
import sys
import tempfile

TOOLS = os.path.dirname(os.path.abspath(__file__))
R = os.path.dirname(TOOLS)


def git(*args, cwd=R):
    return subprocess.run(['git', *args], cwd=cwd, check=True, capture_output=True, text=True).stdout.strip()


def main():
    remote = git('remote', 'get-url', 'origin')
    head = git('rev-parse', '--short', 'HEAD')
    with tempfile.TemporaryDirectory() as tmp:
        vault = os.path.join(tmp, 'vault')
        subprocess.run([sys.executable, os.path.join(TOOLS, 'build_obsidian_notes.py'), vault, R, '--site'], check=True,
                       stdout=subprocess.DEVNULL)
        site = os.path.join(tmp, 'site')
        os.makedirs(site)
        shutil.copy(os.path.join(vault, 'Skills', 'skill-network.html'), os.path.join(site, 'index.html'))
        open(os.path.join(site, '.nojekyll'), 'w').close()  # served as it is, not through Jekyll
        git('init', '-q', '-b', 'gh-pages', cwd=site)
        git('add', '-A', cwd=site)
        git('-c', 'user.name=' + git('config', 'user.name'), '-c', 'user.email=' + git('config', 'user.email'),
            'commit', '-q', '-m', f'Skill network page, built from {head}', cwd=site)
        subprocess.run(['git', 'push', '-q', '--force', remote, 'gh-pages'], cwd=site, check=True)
    print(f'published the page built from {head} to the gh-pages branch')


if __name__ == '__main__':
    main()
