#!/bin/bash
# 深鲸专委工作台 · 回归（数据完整性 / 校验 / 生成结构 / CLI / 导出 / API）
set -uo pipefail
export PATH="/usr/local/bin:$PATH"
cd "$(dirname "$0")/.."
PASS=0; FAIL=0
ok(){ echo "  ✅ $1"; PASS=$((PASS+1)); }
bad(){ echo "  ❌ $1"; FAIL=$((FAIL+1)); }

echo ""; echo "  $(node -p "require('./package.json').name") · 专委工作台验证"
echo "  ────────────────────────────────────────────────"

TMP=$(mktemp -d) || { echo "无法创建临时目录"; exit 1; }
trap 'rm -rf "$TMP"' EXIT
CLI="bin/cli.mjs"

# ── 1. 内置数据：23 个专委、名称齐全、每个 3–5 条议题 ──
node --input-type=module -e "
import { COMMITTEES, TASKS } from './lib/data.mjs';
const 应有 = ['刑事','民事','行政法','婚姻家庭法','知识产权','公司法','法律顾问','仲裁与律师调解','金融','财税法','涉外法律服务','乡村振兴法律','环境资源与能源法','劳动与社会保障法','建设工程与房地产','网络与高新技术','医药卫生','企业合规','破产清算与并购重组','反垄断与反不正当竞争','海商海事','未成年人保护','老年人权益保障'];
if (COMMITTEES.length !== 23) { console.error('专委数量 ' + COMMITTEES.length); process.exit(1); }
const names = COMMITTEES.map(c => c.name);
const 缺 = 应有.filter(n => !names.includes(n));
if (缺.length) { console.error('缺专委: ' + 缺.join(',')); process.exit(1); }
const 坏 = COMMITTEES.filter(c => !Array.isArray(c.topics) || c.topics.length < 3 || c.topics.length > 5 || c.topics.some(t => typeof t !== 'string' || !t.trim()));
if (坏.length) { console.error('议题数量或内容异常: ' + 坏.map(c => c.name).join(',')); process.exit(1); }
if (TASKS.length !== 5) { console.error('任务类数量 ' + TASKS.length); process.exit(1); }
" && ok "23 个专委名称齐全，每个 3–5 条重点议题；5 类任务" || bad "内置数据不完整"

# ── 2. 5 类任务：名称、10–14 项、阶段/角色/等级/交付物齐全 ──
node --input-type=module -e "
import { TASKS, STAGES, LEVELS, ROLE_NAMES } from './lib/data.mjs';
const 应有 = ['年度计划','业务操作指引','案例评选','培训沙龙','立法建议'];
if (TASKS.map(t => t.name).join(',') !== 应有.join(',')) { console.error('任务名不符'); process.exit(1); }
const 阶段 = new Set(STAGES.map(s => s.key));
for (const t of TASKS) {
  if (t.items.length < 10 || t.items.length > 14) { console.error(t.name + ' 清单 ' + t.items.length + ' 项'); process.exit(1); }
  for (const i of t.items) {
    if (!i.id || !i.title || !阶段.has(i.stage) || !ROLE_NAMES.includes(i.role) || !LEVELS[i.level] || !i.deliverable) {
      console.error(t.name + ' 清单项字段不全: ' + JSON.stringify(i)); process.exit(1);
    }
  }
  if (!t.deliverables.length) { console.error(t.name + ' 无交付物'); process.exit(1); }
}
" && ok "5 类任务齐全，每类 10–14 项，清单项字段完整" || bad "任务定义不完整"

# ── 3. 生成结构：清单分组 / 5 个角色 / 4 个季度 / 交付物 / 统计 ──
node --input-type=module -e "
import { generate } from './lib/core.mjs';
const r = generate({ committee: '刑事', task: '年度计划', year: '2027' });
if (!r.ok) { console.error(r.error); process.exit(1); }
if (!Array.isArray(r.checklist) || r.checklist.length < 4) { console.error('清单分组不足'); process.exit(1); }
const 项数 = r.checklist.reduce((a, g) => a + g.items.length, 0);
if (项数 !== r.counts.items || 项数 < 10) { console.error('项数不一致 ' + 项数); process.exit(1); }
if (r.roles.length !== 5 || r.roles.map(x => x.role).join(',') !== '主任,副主任,秘书长,委员,秘书处') { console.error('角色不符'); process.exit(1); }
if (r.roles.some(x => !x.duties.length || typeof x.ownCount !== 'number')) { console.error('角色职责缺失'); process.exit(1); }
if (r.schedule.length !== 4 || r.schedule.map(s => s.quarter).join(',') !== 'Q1,Q2,Q3,Q4') { console.error('季度不符'); process.exit(1); }
if (r.schedule.some(s => !s.nodes.length)) { console.error('季度无节点'); process.exit(1); }
if (r.deliverables.length < 3 || r.deliverables.some(d => !d.name || !d.format || !d.purpose)) { console.error('交付物不全'); process.exit(1); }
" && ok "生成结构完整：清单分组 / 5 角色 / Q1–Q4 / 交付物 / 统计一致" || bad "生成结构不完整"

# ── 4. Markdown 关键字段 + 未填占位 + 徽章 ──
node --input-type=module -e "
import { generate } from './lib/core.mjs';
const r = generate({ committee: '老年人权益保障', task: '立法建议', year: '2028' });
const md = r.markdown;
for (const kw of ['老年人权益保障专业委员会', '立法建议', '2028', '本年度重点议题', '任务清单（按阶段）', '分工建议', '排期表', '交付物清单', '未填', 'powered by dwh', 'deepwhale.org.cn']) {
  if (!md.includes(kw)) { console.error('Markdown 缺: ' + kw); process.exit(1); }
}
if (!md.includes('🔴') || !md.includes('- [ ]')) { console.error('缺等级或勾选框'); process.exit(1); }
" && ok "任务包 Markdown 含专委/任务/年度/议题/清单/分工/排期/交付物/未填/徽章" || bad "Markdown 关键字段缺失"

# ── 5. 校验：未知专委 / 未知任务 / 坏年度 → 400 语义 ──
node --input-type=module -e "
import { generate } from './lib/core.mjs';
const 专 = generate({ committee: '不存在' });
if (专.ok !== false || 专.code !== 400 || !/未收录的专委会/.test(专.error)) { console.error('未知专委未拦住'); process.exit(1); }
const 任 = generate({ task: '不存在' });
if (任.ok !== false || 任.code !== 400 || !/未收录的任务类型/.test(任.error)) { console.error('未知任务未拦住'); process.exit(1); }
for (const y of ['27', '20277', 'abcd', '2027年']) {
  const r = generate({ year: y });
  if (r.ok !== false || r.code !== 400 || !/4 位数字/.test(r.error)) { console.error('坏年度未拦住: ' + y); process.exit(1); }
}
" && ok "未知专委 / 未知任务 / 坏年度（27、20277、abcd、2027年）→ 400" || bad "校验不严"

# ── 6. 空参数默认值 ──
node --input-type=module -e "
import { generate } from './lib/core.mjs';
const r = generate({});
if (!r.ok || r.committee !== '刑事' || r.task !== '年度计划' || !/^\d{4}\$/.test(r.year) || r.term !== '' || r.lead !== '') {
  console.error(JSON.stringify({ ok: r.ok, committee: r.committee, task: r.task, year: r.year, term: r.term, lead: r.lead })); process.exit(1);
}
" && ok "空参数 → 刑事 / 年度计划 / 当前年 / 届次与负责人留空" || bad "空参数默认值不对"

# ── 7. CLI --json ──
node "$CLI" --committee 刑事 --task 年度计划 --year 2027 --json > "$TMP/gen.json" 2>"$TMP/gen.err"
[ "$?" = "0" ] && ok "CLI --json exit 0" || bad "CLI --json 失败：$(head -2 "$TMP/gen.err")"
node -e "
const r = JSON.parse(require('fs').readFileSync('$TMP/gen.json','utf8'));
if (r.committee !== '刑事' || r.task !== '年度计划' || r.year !== '2027') { console.error('字段不符'); process.exit(1); }
if (!Array.isArray(r.checklist) || !r.markdown.includes('任务包')) { console.error('结构不全'); process.exit(1); }
" && ok "CLI --json 输出专委/任务/年度与完整结构" || bad "CLI --json 内容不对"

# ── 8. CLI --list ──
OUT=$(node "$CLI" --list 2>&1)
echo "$OUT" | grep -q "23 个专委会\|专委会（23）" && echo "$OUT" | grep -q "任务类型（5）" \
  && echo "$OUT" | grep -q "老年人权益保障" && echo "$OUT" | grep -q "立法建议" \
  && ok "CLI --list 列出 23 个专委与 5 类任务" || bad "CLI --list 输出不完整"

# ── 9. CLI 错误参数 → exit 2 ──
node "$CLI" --committee 不存在 >/dev/null 2>&1; [ "$?" = "2" ] && ok "CLI 未知专委 → exit 2" || bad "CLI 未知专委未 exit 2"
node "$CLI" --task 不存在 >/dev/null 2>&1; [ "$?" = "2" ] && ok "CLI 未知任务 → exit 2" || bad "CLI 未知任务未 exit 2"
node "$CLI" --year 27 >/dev/null 2>&1; [ "$?" = "2" ] && ok "CLI 坏年度 → exit 2" || bad "CLI 坏年度未 exit 2"

# ── 10. CLI --demo ──
OUT=$(node "$CLI" --demo 2>&1)
[ "$?" = "0" ] && echo "$OUT" | grep -q "任务包" && echo "$OUT" | grep -q "分工建议" \
  && ok "CLI --demo 生成示例任务包" || bad "CLI --demo 失败"

# ── 11. CLI --out：目录名 + 两个文件 ──
node "$CLI" --committee 知识产权 --task 业务操作指引 --year 2027 --out "$TMP/out" >/dev/null 2>&1
[ -s "$TMP/out/2027-知识产权-业务操作指引/任务包.md" ] && ok "CLI --out 写出 任务包.md（目录 年份-专委-任务）" || bad "缺少 任务包.md 或目录名不对"
[ -s "$TMP/out/2027-知识产权-业务操作指引/任务清单.csv" ] && ok "CLI --out 写出 任务清单.csv" || bad "缺少 任务清单.csv"

# ── 12. CSV：BOM + 表头 + 行数 ──
CSV="$TMP/out/2027-知识产权-业务操作指引/任务清单.csv"
head -c 3 "$CSV" | grep -q $'\xef\xbb\xbf' && ok "CSV 带 UTF-8 BOM（Excel 可直接打开）" || bad "CSV 缺 BOM"
head -1 "$CSV" | grep -q "阶段,序号,任务项,负责角色,必做等级,交付物,完成情况" && ok "CSV 表头正确" || bad "CSV 表头不对"
ROWS=$(tail -n +2 "$CSV" | grep -c "S1\|启动筹备\|调研起草\|审议定稿\|发布落实\|总结归档")
[ "$ROWS" -ge 10 ] && [ "$ROWS" -le 14 ] && ok "CSV 数据行数 = 清单项数（$ROWS 行）" || bad "CSV 行数异常（$ROWS）"

# ── 13. 面板：官方徽章 / 右下角 / 版本号 / 离线 ──
C="lib/client.js"
grep -q "data:image/png;base64," "$C" && grep -q "alt: 'powered by dwh'" "$C" \
  && grep -q "https://deepwhale.org.cn" "$C" && grep -q "right: 16px" "$C" && grep -q "bottom: 12px" "$C" \
  && grep -q "'v' + 版本" "$C" && grep -q "slots.register" "$C" \
  && ok "面板含官方徽章（右下角 / 链接 / 版本号）" || bad "面板徽章或版本号不符合规范"
EXTRA=$(grep -oE "https?://[^'\"]+" "$C" | grep -v "deepwhale.org.cn" | sort -u)
[ -z "$EXTRA" ] && ok "面板不引外部网络资源（离线）" || bad "面板引了外部资源：$EXTRA"

# ── 13.5 面板渲染冒烟（最小 React 替身） ──
if node tests/panel-smoke.mjs > "$TMP/panel.log" 2>&1; then
  ok "面板渲染冒烟：23 专委 + 5 任务，生成后五区齐全"
else
  bad "面板渲染冒烟失败：$(tail -3 "$TMP/panel.log" | tr '\n' ' ')"
fi

# ── 14. API 冒烟 ──
if node tests/api-smoke.mjs > "$TMP/api.log" 2>&1; then
  ok "后端出口冒烟通过（info/options/generate/save/400/404）"
else
  bad "后端出口冒烟失败：$(tail -4 "$TMP/api.log" | tr '\n' ' ')"
fi

# ── 15. 可加载性（有 guard 脚本就跑） ──
GUARD="$HOME/dsh-guard/_shared/check-plugin-loadable.mjs"
if [ -f "$GUARD" ]; then
  if node "$GUARD" . > "$TMP/load.log" 2>&1; then
    ok "check-plugin-loadable 通过（宿主/客户端/组合层）"
  else
    bad "check-plugin-loadable 失败：$(tail -4 "$TMP/load.log" | tr '\n' ' ')"
  fi
  BADGE="$HOME/dsh-guard/_shared/check-panel-badge.mjs"
  if [ -f "$BADGE" ]; then
    if node "$BADGE" . > "$TMP/badge.log" 2>&1; then
      ok "check-panel-badge 通过（官方 PNG / 右下角 / powered by dwh）"
    else
      bad "check-panel-badge 失败：$(tail -4 "$TMP/badge.log" | tr '\n' ' ')"
    fi
  fi
fi

echo ""
echo "  ────────────────────────────────────────────────"
echo "  通过 $PASS · 失败 $FAIL"; echo ""
[ "$FAIL" -eq 0 ] || exit 1
