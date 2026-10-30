#!/usr/bin/env node
/** 深鲸专委工作台 · CLI：按专委 + 任务类型生成任务包 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { generate, options, safeDirName } from '../lib/core.mjs';

const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const opt = (f, d) => {
  const i = argv.indexOf(f);
  return i >= 0 && i + 1 < argv.length ? argv[i + 1] : d;
};

const 用法 = `深鲸专委工作台

用法：
  dsh-legal-committee --committee 刑事 --task 年度计划 --year 2027
  dsh-legal-committee --committee 刑事 --task 案例评选 --year 2027 --term 第九届 --lead 某律师
  dsh-legal-committee --committee 刑事 --task 年度计划 --json
  dsh-legal-committee --demo [--out 目录]
  dsh-legal-committee --list
  dsh-legal-committee --help

选项：
  --committee <名称>  专委会名称（23 个之一；省略取第一个）
  --task <名称>       任务类型（年度计划/业务操作指引/案例评选/培训沙龙/立法建议；省略取第一个）
  --year <4 位>       年度（省略取当前年份）
  --term <届次>       届次（可留空）
  --lead <负责人>     负责人（可留空）
  --json              输出 JSON（含 markdown）
  --out <目录>        同时写出 任务包.md + 任务清单.csv（目录下按 年份-专委-任务 建子目录）
  --demo              用示例参数生成
  --list              列出全部专委与任务

生成是确定性的：不调模型、不联网、不含真实人名与届次。`;

if (has('--help') || has('-h') || argv.length === 0) {
  console.log(用法);
  process.exit(0);
}

if (has('--list')) {
  const o = options();
  console.log('专委会（' + o.committees.length + '）：');
  o.committees.forEach((c) => console.log(`  - ${c.name}（重点议题 ${c.topics.length} 条）`));
  console.log('\n任务类型（' + o.tasks.length + '）：');
  o.tasks.forEach((t) => console.log(`  - ${t.name}（${t.items} 项清单）`));
  process.exit(0);
}

const demo = has('--demo');
const raw = {
  committee: demo ? '刑事' : opt('--committee', ''),
  task: demo ? '年度计划' : opt('--task', ''),
  year: demo ? '' : opt('--year', ''),
  term: demo ? '' : opt('--term', ''),
  lead: demo ? '' : opt('--lead', ''),
};

const r = generate(raw);
if (!r.ok) {
  console.error('生成失败：' + r.error);
  console.error('用 --list 查看可选的专委与任务。');
  process.exit(2);
}

if (has('--json')) {
  const { csv, ...out } = r;
  console.log(JSON.stringify(out, null, 2));
} else {
  process.stdout.write(r.markdown);
}

if (has('--out')) {
  const base = opt('--out', '');
  if (!base) { console.error('--out 需要给一个目录'); process.exit(2); }
  const dir = join(base, safeDirName(r));
  mkdirSync(dir, { recursive: true });
  const md = join(dir, '任务包.md');
  const csv = join(dir, '任务清单.csv');
  writeFileSync(md, r.markdown, 'utf8');
  writeFileSync(csv, r.csv, 'utf8');
  console.error('已写出：' + md);
  console.error('已写出：' + csv);
}
