# dsh-ide-git

[![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com)

简体中文 | [English](README_EN.md)

> 在 DeepSeek Harness 里看改动、查提交历史、切换分支。选中几行代码，还能直接放进对话框里提问。

## 安装

**桌面端**：在「插件」里安装 `dsh-ide-git`。

**Web 端**：运行下面的命令，然后重启 DSH。

```bash
dsh plugin --profile web add dsh-ide-git
```

开始会话后，点「对话」旁的 **Git** 标签，或在右侧栏打开 **Git**。想放在底部工作台，再安装 [dsh-better-sidebar](https://github.com/omdsh-dev/DSH-better-sidebar)。

## 查看改动并提交

1. 在「变更」里双击文件，逐行检查改动。
2. 选好要提交的文件，点「暂存」。
3. 写好提交信息，按 `Ctrl+Enter`（macOS 用 `⌘+Enter`）提交。

**只想提交到本地？** 用「提交」。「提交并推送」会直接推送到远端，不会再弹窗确认。

## 查看历史和分支

| 面板 | 操作 |
| --- | --- |
| <img src="docs/screenshots/1-bottom-workbench.png" width="480" alt="底部工作台的分支、历史和变更面板"> | 双击分支只看历史，不会切换分支。要切换或合并，右键点分支。 |
| <img src="docs/screenshots/5-commit-detail.png" width="480" alt="提交详情与文件差异"> | 双击一条提交查看详情。想问某段改动的原因？选中差异里的几行，右键选「发送到对话」。 |

工作区里有多个仓库时，点「全部仓库」就能一起看。远程会话需要在远程主机上安装并授权本插件。

---

[更新记录](https://github.com/KannaKuron/dsh-ide-git/releases) · [反馈问题](https://github.com/KannaKuron/dsh-ide-git/issues) · [MIT](LICENSE)
