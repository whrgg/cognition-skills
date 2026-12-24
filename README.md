# 认知探索 Skills

一套用于日常探索和实际工作的中文 Codex 技能。可以单独安装，也可以配合使用。

| 技能 | 何时使用 | 试用示例 |
| --- | --- | --- |
| [horizon-brief](skills/horizon-brief/SKILL.md) | 用 5–10 分钟读懂一个值得探索的问题，结合一手证据和反例形成判断 | `$horizon-brief 写一篇试稿，探讨自动配音普及后哪些工作会变得更重要。` |
| [work-blindspots](skills/work-blindspots/SKILL.md) | 在做事时发现能改变做法的专业知识、可迁移原理和延伸机会 | `$work-blindspots 我要让镜头依次扫过十张图卡，怎样方便后期调整节奏？` |

## 安装

克隆仓库后，把所需技能的整个目录复制到 Codex 技能目录。默认位置是 `~/.codex/skills/`，设置了 `CODEX_HOME` 时使用该目录下的 `skills/`。保留目录内的 `agents/` 和 `references/`。已有同名版本时，先比较本地改动。

在仓库根目录运行以下 PowerShell 命令可安装两个技能，跳过已有目录。

```powershell
$base = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME '.codex' }
$dest = Join-Path $base 'skills'
New-Item -ItemType Directory -Force -Path $dest | Out-Null
foreach ($name in 'horizon-brief','work-blindspots') {
    $target = Join-Path $dest $name
    if (Test-Path -LiteralPath $target) { Write-Warning "已存在，跳过 $name"; continue }
    Copy-Item -LiteralPath (Join-Path 'skills' $name) -Destination $target -Recurse
}
```

新开会话后用表格中的示例试用。定时推送需要另行设置。希望跨项目主动补盲时，可在个人全局 `AGENTS.md` 中追加以下规则，保留原有指令。

> 新的实际任务开始时主动读取并应用 $work-blindspots。优先结合现场介绍能增加选择的专业方法、原理或机会。有价值时自然带出，无增量时直接完成。简单操作和闲聊无需额外步骤。

## 迭代与隐私

- 仓库保存技能定义、界面配置和事实核查规范。两个技能使用本机的 `$CODEX_HOME/cognition/`（默认 `~/.codex/cognition/`）存放个人记录。请勿提交个人记录、聊天、密钥或本机全局配置。
- 两份 `references/共用规范.md` 保持一致，便于独立分发。更新规范时同时检查两份文件。
- 仓库与已安装目录各自独立。更新后对比差异，再将改动同步到需要使用的设备。分享改进案例时，请脱敏并写清场景、实际表现和预期表现。
