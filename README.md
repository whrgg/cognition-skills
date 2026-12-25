# Codex 个人技能库

收录 16 个个人技能，涵盖认知探索、学习、工程实践与工具回放。

## 认知探索

| 技能 | 何时使用 | 试用示例 |
| --- | --- | --- |
| [horizon-brief](skills/horizon-brief/SKILL.md) | 用 5–10 分钟读懂一个值得探索的问题，结合一手证据和反例形成判断 | `$horizon-brief 写一篇试稿，探讨自动配音普及后哪些工作会变得更重要。` |
| [work-blindspots](skills/work-blindspots/SKILL.md) | 每轮检查非简单请求，只在关键遗漏影响判断时提醒 | `$work-blindspots 我要让镜头依次扫过十张图卡，怎样方便后期调整节奏？` |

## 其他个人技能

| 技能 | 用途 |
| --- | --- |
| [ask-matt](skills/ask-matt/SKILL.md) | 选择合适的技能和工作流程 |
| [codebase-design](skills/codebase-design/SKILL.md) | 设计模块边界与代码结构 |
| [diagnosing-bugs](skills/diagnosing-bugs/SKILL.md) | 复现问题并验证修复 |
| [domain-modeling](skills/domain-modeling/SKILL.md) | 整理领域模型、术语与设计决策 |
| [grill-me](skills/grill-me/SKILL.md) | 通过追问打磨方案，依赖 grilling |
| [grill-with-docs](skills/grill-with-docs/SKILL.md) | 访谈并生成设计文档，依赖 grilling 和 domain-modeling |
| [grilling](skills/grilling/SKILL.md) | 通过访谈检验计划与假设 |
| [handoff](skills/handoff/SKILL.md) | 整理会话交接文档 |
| [learning-partner](skills/learning-partner/SKILL.md) | 结合真实项目进行中文结对学习 |
| [prototype](skills/prototype/SKILL.md) | 用原型验证设计问题 |
| [research](skills/research/SKILL.md) | 基于一手资料调研 |
| [tdd](skills/tdd/SKILL.md) | 测试驱动开发 |
| [teach](skills/teach/SKILL.md) | 在工作区组织教学和练习 |
| [tool-replay](skills/tool-replay/SKILL.md) | 将工具调用记录整理成离线 HTML 回放 |

## 安装

克隆仓库后，把所需技能的整个目录复制到 Codex 技能目录。默认位置是 `~/.codex/skills/`，设置了 `CODEX_HOME` 时使用该目录下的 `skills/`。保留目录内的脚本、资源和参考资料。已有同名版本时，先比较本地改动。

在仓库根目录运行以下 PowerShell 命令可安装全部 16 个技能，跳过已有目录。

```powershell
$base = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME '.codex' }
$dest = Join-Path $base 'skills'
New-Item -ItemType Directory -Force -Path $dest | Out-Null
foreach ($dir in Get-ChildItem -LiteralPath 'skills' -Directory) {
    $name = $dir.Name
    if (!(Test-Path -LiteralPath (Join-Path $dir.FullName 'SKILL.md'))) { continue }
    $target = Join-Path $dest $name
    if (Test-Path -LiteralPath $target) { Write-Warning "已存在，跳过 $name"; continue }
    Copy-Item -LiteralPath (Join-Path 'skills' $name) -Destination $target -Recurse
}
```

新开会话后用表格中的示例试用。定时推送需要另行设置。希望跨项目主动补盲时，将以下规则加入个人全局 `AGENTS.md`。已有补盲入口时只替换该段，保留其他指令。

> 每轮对所有非简单请求主动读取并应用个人技能 work-blindspots/SKILL.md（位于 CODEX_HOME 的 skills 目录，默认 ~/.codex/skills），不限领域、项目、阶段或其他技能。正文已在上下文可直接用，缺失则重读。只有目标明确、低风险、无需实质取舍且没有重要隐含前提的简单问题或操作才跳过；按实际影响判断，不看字数。拿不准时静默检查。
>
> 回答或执行前独立检查目标、假设、证据与替代路径；关键投入前、出现新证据或反复返工时重新判断。发现会改变决策、路径、验收标准或打开新可能的遗漏时，在失去选择前简短指出影响和下一步，再在授权内继续。没有实质增益就直接完成，不报告检查过程，不重复提醒。

升级时注意：上面的安装命令会跳过同名目录。请先备份并对比本地 `work-blindspots`，合并新版 `SKILL.md` 和 `agents/openai.yaml`，再同步全局入口并新开会话。

两个技能各带一份相同的 `scripts/knowledge.py`，需要 Python 3.9+。按[共用规范](skills/work-blindspots/references/共用规范.md)按需查询和更新本地记录。不会后台监听其他软件。用 `python -X utf8 -m unittest discover -s tests -v` 验证判断逻辑及两份文件的一致性。

## 迭代与隐私

- 仓库保存技能定义、界面配置和事实核查规范。认知探索的两个技能使用本机的 `$CODEX_HOME/cognition/`（默认 `~/.codex/cognition/`）存放个人记录。请勿提交个人记录、聊天、密钥或本机全局配置。
- 两份 `references/共用规范.md` 保持一致，便于独立分发。更新规范时同时检查两份文件。
- 仓库与已安装目录各自独立。更新后对比差异，再将改动同步到需要使用的设备。分享改进案例时，请脱敏并写清场景、实际表现和预期表现。

## 第三方来源

下列技能包含来自 [Matt Pocock 的 skills 仓库](https://github.com/mattpocock/skills) 的内容，保留 [MIT 许可及版权声明](LICENSES/mattpocock-skills.txt)。这里保存本机安装版本，部分文件与上游有差异。

`ask-matt`、`codebase-design`、`diagnosing-bugs`、`domain-modeling`、`grill-me`、`grill-with-docs`、`grilling`、`handoff`、`prototype`、`research`、`tdd`、`teach`。

部分技能可能提及未安装的其他技能。仓库仅收录本机 Codex 个人技能目录，不含系统内置技能、插件缓存或个人运行记录。
