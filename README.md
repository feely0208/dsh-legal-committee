# 深鲸专委工作台（DSH 插件）

**律师协会专业委员会的一张任务台**：选专委会、选任务、填年度，直接拿到按阶段分组的任务清单、分工建议、季度排期与交付物清单，可复制 Markdown 或导出 `任务包.md` + `任务清单.csv`。

- 23 个全国律协专业委员会，每个配 3–5 条本年度重点议题
- 5 类任务：年度计划 / 业务操作指引 / 案例评选 / 培训沙龙 / 立法建议，每类 13–14 项清单
- 清单按 🔴 必做 / 🟡 建议 / ⚪ 可选 分级，按启动→调研→审议→发布→归档分阶段
- 分工按主任 / 副主任 / 秘书长 / 委员 / 秘书处，只写职责，不写人名
- 排期自动落到 Q1–Q4；交付物给文件名、格式、用途
- **确定性生成**：不调模型、不联网、不含真实人名与届次；同样输入永远同样输出

## 安装

```bash
dsh plugin --profile web add @deepwhale-cn/dsh-legal-committee
```

重启 DSH 后侧栏出现「法律·专委工作台」。

## 面板

左侧选专委会 → 顶部选任务类型 → 填年度 / 届次 / 负责人（可留空）→ 生成。
右侧依次是：重点议题、任务清单（可勾选）、分工建议、排期表、交付物清单。
底部按钮：复制 Markdown（含当前勾选状态）/ 导出到 `~/Desktop/专委工作台/<年份>-<专委>-<任务>/`。

## CLI

```bash
dsh-legal-committee --committee 刑事 --task 年度计划 --year 2027
dsh-legal-committee --committee 知识产权 --task 业务操作指引 --year 2027 --json
dsh-legal-committee --committee 刑事 --task 案例评选 --year 2027 --out ~/Desktop/专委包
dsh-legal-committee --demo
dsh-legal-committee --list
```

## API

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/dsh-legal-committee/api/info` | 版本与数据规模 |
| GET | `/dsh-legal-committee/api/options` | 专委会、任务类型、默认值 |
| POST | `/dsh-legal-committee/api/generate` | `{committee,task,year,term,lead}` → 清单/分工/排期/交付物/markdown |
| POST | `/dsh-legal-committee/api/save` | 同上，另写 md + csv；可传 `out` 指定根目录 |

校验：专委或任务不存在 → 400；年度不是 4 位数字 → 400；空参数取默认值。

## 测试

```bash
bash tests/run.sh
```

覆盖：23 个专委齐全、每个专委 3–5 条议题、5 类任务齐全、每类 10–14 项、生成结构完整、Markdown 关键字段、未知专委 400、坏年度 400、导出两个文件、CSV BOM、CLI 与 API 冒烟。

## 许可

MIT。输出为模板化工作清单，不构成法律意见；对外报送前由专委会秘书长按协会口径核对。
