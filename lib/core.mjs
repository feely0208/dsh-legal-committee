/**
 * 深鲸专委工作台 · 生成引擎（纯 Node，零外部依赖）
 *
 * 确定性生成：同一组输入必得同一份任务包，不调模型、不联网。
 * 不写真实人名 / 届次 / 文号 / 金额：这些只从入参来，留空就写「未填」。
 */
import {
  COMMITTEES, TASKS, STAGES, LEVELS, ROLE_NAMES, ROLE_BASE,
  findCommittee, findTask, stageOf,
} from './data.mjs';

const 默认年度 = () => String(new Date().getFullYear());

const 字 = (v) => (v === undefined || v === null ? '' : String(v).trim());

const 清 = (v, n = 80) => 字(v).replace(/[\r\n\t]+/g, ' ').slice(0, n);

/**
 * 归一化入参并校验。
 * 空专委/空任务/空年度 → 默认值；非空但不认识 / 年度不是 4 位 → 报错。
 */
export function normalizeInput(raw = {}) {
  const 原专委 = 清(raw.committee);
  const 原任务 = 清(raw.task);
  const 原年度 = 清(raw.year);
  const 届次 = 清(raw.term);
  const 负责人 = 清(raw.lead);

  const committee = 原专委 || COMMITTEES[0].name;
  const task = 原任务 || TASKS[0].name;
  const year = 原年度 || 默认年度();

  const c = findCommittee(committee);
  if (!c) {
    return { ok: false, code: 400, error: `未收录的专委会「${committee}」。可选：${COMMITTEES.map((x) => x.name).join('、')}` };
  }
  const t = findTask(task);
  if (!t) {
    return { ok: false, code: 400, error: `未收录的任务类型「${task}」。可选：${TASKS.map((x) => x.name).join('、')}` };
  }
  if (!/^\d{4}$/.test(year)) {
    return { ok: false, code: 400, error: `年度须为 4 位数字（如 2027），收到「${year}」` };
  }

  return { ok: true, committee: c, task: t, year, term: 届次, lead: 负责人 };
}

function 清单分组(t) {
  return STAGES.map((s) => {
    const items = t.items
      .filter((i) => i.stage === s.key)
      .map((i) => ({
        id: i.id,
        stage: s.key,
        stageName: s.name,
        title: i.title,
        role: i.role,
        level: i.level,
        levelLabel: LEVELS[i.level].label,
        deliverable: i.deliverable,
      }));
    return { stage: s.key, stageName: s.name, period: s.period, items };
  }).filter((g) => g.items.length > 0);
}

function 分工(t) {
  return ROLE_NAMES.map((role) => {
    const owns = t.items.filter((i) => i.role === role).map((i) => i.title);
    return {
      role,
      duties: [...ROLE_BASE[role], t.focus[role] || ''],
      focus: t.focus[role] || '',
      owns,
      ownCount: owns.length,
    };
  });
}

function 排期(groups) {
  // 阶段多于 4 个时并入最后一个季度，保证排期表始终是 Q1–Q4 四行
  const 桶 = new Map();
  groups.forEach((g, idx) => {
    const q = 'Q' + Math.min(idx + 1, 4);
    const 必做 = g.items.filter((i) => i.level === 'must');
    const 取 = (必做.length ? 必做 : g.items).slice(0, 2);
    const cur = 桶.get(q) || { quarter: q, stage: g.stage, stageName: g.stageName, period: g.period, nodes: [] };
    if (cur.stage !== g.stage) cur.stageName += ' / ' + g.stageName;
    cur.nodes.push(...取.map((i) => ({ title: i.title, role: i.role, deliverable: i.deliverable })));
    桶.set(q, cur);
  });
  return [...桶.values()];
}

function 交付物(t) {
  return t.deliverables.map((d) => ({ ...d, stageName: stageOf(d.stage).name, period: stageOf(d.stage).period }));
}

const 层级计数 = (t) => ({
  must: t.items.filter((i) => i.level === 'must').length,
  suggest: t.items.filter((i) => i.level === 'suggest').length,
  optional: t.items.filter((i) => i.level === 'optional').length,
});

function 时间戳() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

const 显 = (v) => (v ? v : '未填');

/** 生成 Markdown 任务包 */
export function buildMarkdown(g, t) {
  const out = [];
  const 委 = `${g.committee}专业委员会`;
  const 计数 = 层级计数(t);

  out.push(`# ${g.year} 年${委} · ${t.name} 任务包`, '');
  out.push(`- 专委会：${委}`);
  out.push(`- 任务类型：${t.name}`);
  out.push(`- 年度：${g.year}`);
  out.push(`- 届次：${显(g.term)}`);
  out.push(`- 负责人：${显(g.lead)}`);
  out.push(`- 生成时间：${g.generatedAt}`);
  out.push(`- 清单规模：${t.items.length} 项（🔴 必做 ${计数.must} / 🟡 建议 ${计数.suggest} / ⚪ 可选 ${计数.optional}）`);
  out.push('- 生成方式：内置模板确定性生成，不调用模型、不联网；人名与届次只取输入，不编造', '');

  out.push('## 一、本年度重点议题', '');
  (g.topics || []).forEach((x, i) => out.push(`${i + 1}. ${x}`));
  out.push('');

  out.push('## 二、任务清单（按阶段）', '');
  for (const grp of g.checklist) {
    out.push(`### ${grp.stageName}（${grp.period}）· ${grp.items.length} 项`, '');
    for (const i of grp.items) {
      out.push(`- [ ] ${i.levelLabel} ${i.title}（${i.role}｜交付物：${i.deliverable}）`);
    }
    out.push('');
  }

  out.push('## 三、分工建议', '');
  out.push('| 角色 | 职责 | 对应清单项 |');
  out.push('|---|---|---|');
  for (const r of g.roles) {
    out.push(`| ${r.role} | ${r.duties.filter(Boolean).join('；')} | ${r.owns.join('、') || '—'} |`);
  }
  out.push('');

  out.push('## 四、排期表', '');
  out.push('| 季度 | 时间 | 关键节点 | 牵头 |');
  out.push('|---|---|---|---|');
  for (const s of g.schedule) {
    out.push(`| ${s.quarter} | ${s.period} | ${s.nodes.map((n) => n.title).join('；') || '—'} | ${[...new Set(s.nodes.map((n) => n.role))].join('、') || '—'} |`);
  }
  out.push('');

  out.push('## 五、交付物清单', '');
  out.push('| 文件名 | 格式 | 用途 | 阶段 |');
  out.push('|---|---|---|---|');
  for (const d of g.deliverables) {
    out.push(`| ${d.name} | ${d.format} | ${d.purpose} | ${d.stageName} |`);
  }
  out.push('');

  out.push('## 六、使用说明', '');
  out.push('- 勾选框可直接在 Markdown 中勾选；🔴 必做 / 🟡 建议 / ⚪ 可选 三档，先保证必做项闭环。');
  out.push('- 年度、届次、负责人留空时写「未填」，不影响清单与排期生成；正式报送前补齐。');
  out.push('- 排期按阶段自动落到四个季度，具体日期由专委会按协会年度安排微调。');
  out.push('- 交付物文件名是建议名，报送时按协会模板与本专委编号规则调整。');
  out.push('- 本任务包为模板化工作清单，不含真实人名、届次与法律意见；对外报送前由专委会秘书长按协会口径核对。');
  out.push('');
  out.push('---');
  out.push('');
  out.push('> powered by dwh · [deepwhale.org.cn](https://deepwhale.org.cn)');
  return out.join('\n') + '\n';
}

/** CSV 单元格转义 */
function csvCell(v) {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

/** 生成任务清单 CSV（带 UTF-8 BOM，Excel 双击不乱码） */
export function buildCsv(g) {
  const 行 = [['阶段', '序号', '任务项', '负责角色', '必做等级', '交付物', '完成情况']];
  let n = 0;
  for (const grp of g.checklist) {
    for (const i of grp.items) {
      n += 1;
      // 等级列用文字 + 方块符号，方便在 Excel 里筛「必做」
      行.push([grp.stageName, String(n).padStart(2, '0'), i.title, i.role, i.levelLabel, i.deliverable, '☐']);
    }
  }
  const 文 = 行.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
  return '\ufeff' + 文;
}

/** 目录名：年份-专委-任务（去掉路径分隔符与非法字符） */
export function safeDirName(g) {
  const 合 = `${g.year}-${g.committee}-${g.task}`;
  return 合.replace(/[\\/:*?"<>|\s]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
}

/** 主入口：raw → 完整任务包 */
export function generate(raw = {}) {
  const n = normalizeInput(raw);
  if (!n.ok) return n;

  const groups = 清单分组(n.task);
  const g = {
    committee: n.committee.name,
    topics: [...n.committee.topics],
    task: n.task.name,
    year: n.year,
    term: n.term,
    lead: n.lead,
    generatedAt: 时间戳(),
    checklist: groups,
    roles: 分工(n.task),
    schedule: 排期(groups),
    deliverables: 交付物(n.task),
  };
  g.counts = {
    items: n.task.items.length,
    stages: groups.length,
    must: 层级计数(n.task).must,
    suggest: 层级计数(n.task).suggest,
    optional: 层级计数(n.task).optional,
    roles: g.roles.length,
    deliverables: g.deliverables.length,
  };
  g.markdown = buildMarkdown(g, n.task);
  g.csv = buildCsv(g);
  return { ok: true, ...g };
}

/** 选项（面板下拉与 CLI --list 共用） */
export function options() {
  return {
    committees: COMMITTEES.map((c) => ({ name: c.name, topics: [...c.topics] })),
    tasks: TASKS.map((t) => ({ name: t.name, desc: t.desc, items: t.items.length })),
    defaults: { year: 默认年度(), term: '', lead: '' },
  };
}
