# dsh-ide-git

[![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com)

[简体中文](README.md) | English

> Review changes, browse history, and switch branches in DeepSeek Harness. Send selected lines from a diff to the chat box to ask about them.

## Install

**Desktop:** Open Plugins and install `dsh-ide-git`.

**Web:** Run the following command, then restart DSH:

```bash
dsh plugin --profile web add dsh-ide-git
```

Start a session and open **Git** beside the conversation tab or in the right sidebar. The optional [dsh-better-sidebar](https://github.com/omdsh-dev/DSH-better-sidebar) plugin also lets you open Git in the bottom panel.

## Review and commit changes

1. In **Changes**, double-click a file to review its diff.
2. Stage the files you want to include.
3. Write a commit message and press `Ctrl+Enter` (`⌘+Enter` on macOS).

**Want a local commit only?** Choose **Commit**. **Commit and push** pushes to the remote without another confirmation.

## Explore branches and history

| Panel | Action |
| --- | --- |
| <img src="docs/screenshots/1-bottom-workbench.png" width="480" alt="Branches, history, and changes in the bottom panel"> | Double-click a branch to see its history without switching to it. Right-click to check out or merge. |
| <img src="docs/screenshots/5-commit-detail.png" width="480" alt="Commit details and file diff"> | Double-click a commit for details. To ask about a change, select lines in the diff, right-click, and choose **Send to chat**. |

Choose **All repositories** to review several repositories at once. For remote sessions, install and authorize the plugin on the remote host.

---

[Release notes](https://github.com/KannaKuron/dsh-ide-git/releases) · [Report an issue](https://github.com/KannaKuron/dsh-ide-git/issues) · [MIT](LICENSE)
