#!/usr/bin/env node
/**
 * 后端出口冒烟：不启动 DSH，用假 ctx 抓 handler 直接发请求。
 * 覆盖 info / options / generate / save / 400 校验 / 404。
 */
import { Readable } from 'node:stream';
import { existsSync, readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { registerApi } from '../lib/api.js';

let handler = null;
registerApi({ webServer: { register: (o) => { handler = o.handler; } }, logger: { warn() {} } });
if (!handler) { console.error('❌ registerApi 没有注册 handler'); process.exit(1); }

function call(path, method = 'GET', body = null) {
  const req = Object.assign(
    Readable.from(body === null ? [] : [Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))]),
    { method, url: path },
  );
  const res = {
    code: 0, headers: null, body: '',
    writeHead(code, headers) { this.code = code; this.headers = headers; },
    end(s) { this.body = s; },
  };
  return handler(req, res).then(() => ({
    code: res.code,
    json: (() => { try { return JSON.parse(res.body); } catch { return null; } })(),
    text: res.body,
  }));
}

let pass = 0; let fail = 0;
const ok = (m) => { console.log('  ✅ ' + m); pass++; };
const bad = (m) => { console.log('  ❌ ' + m); fail++; };
const 断 = (cond, m) => (cond ? ok(m) : bad(m));

// 1) info
{
  const r = await call('/dsh-legal-committee/api/info');
  断(r.code === 200 && r.json?.ok === true && r.json.version === '0.1.0' && r.json.committees === 23 && r.json.tasks === 5,
    'GET /api/info → 200 + v0.1.0 + 23 专委 / 5 任务');
}
// 2) options
{
  const r = await call('/dsh-legal-committee/api/options');
  const j = r.json;
  断(r.code === 200 && j?.ok === true && j.committees.length === 23 && j.tasks.length === 5 && typeof j.defaults.year === 'string',
    'GET /api/options → 专委/任务/默认值齐全');
}
// 3) generate 形状
{
  const r = await call('/dsh-legal-committee/api/generate', 'POST', { committee: '刑事', task: '年度计划', year: '2027', term: '第九届', lead: '某律师' });
  const j = r.json;
  const 形状 = j?.ok === true
    && j.committee === '刑事' && j.task === '年度计划' && j.year === '2027'
    && Array.isArray(j.checklist) && j.checklist.length >= 4
    && j.checklist.every((g) => Array.isArray(g.items) && g.items.length > 0)
    && Array.isArray(j.roles) && j.roles.length === 5
    && Array.isArray(j.schedule) && j.schedule.length === 4
    && Array.isArray(j.deliverables) && j.deliverables.length >= 3
    && typeof j.markdown === 'string' && j.markdown.length > 500
    && typeof j.counts?.items === 'number';
  断(形状, 'POST /api/generate → 清单/分工/排期/交付物/markdown 结构完整');
  断(j.markdown.includes('分工建议') && j.markdown.includes('排期表') && j.markdown.includes('交付物清单') && j.markdown.includes('第九届'),
    '生成 Markdown 含分工/排期/交付物与届次');
}
// 4) 未知专委 400
{
  const r = await call('/dsh-legal-committee/api/generate', 'POST', { committee: '不存在', task: '年度计划', year: '2027' });
  断(r.code === 400 && r.json?.ok === false && /未收录的专委会/.test(r.json.error), '未知专委 → 400');
}
// 5) 未知任务 400
{
  const r = await call('/dsh-legal-committee/api/generate', 'POST', { committee: '刑事', task: '不存在', year: '2027' });
  断(r.code === 400 && /未收录的任务类型/.test(r.json?.error || ''), '未知任务 → 400');
}
// 6) 坏年度 400
{
  const r = await call('/dsh-legal-committee/api/generate', 'POST', { committee: '刑事', task: '年度计划', year: '27' });
  断(r.code === 400 && /4 位数字/.test(r.json?.error || ''), '年度 27 → 400');
  const r2 = await call('/dsh-legal-committee/api/generate', 'POST', { year: 'abcd' });
  断(r2.code === 400, '年度 abcd → 400');
}
// 7) 空参数默认值
{
  const r = await call('/dsh-legal-committee/api/generate', 'POST', {});
  断(r.code === 200 && r.json?.ok === true && r.json.committee === '刑事' && r.json.task === '年度计划' && /^\d{4}$/.test(r.json.year),
    '空参数 → 默认 刑事 / 年度计划 / 当前年');
}
// 8) save 两个文件 + BOM
{
  const dir = mkdtempSync(join(tmpdir(), 'cm-api-'));
  try {
    const r = await call('/dsh-legal-committee/api/save', 'POST', { committee: '知识产权', task: '业务操作指引', year: '2027', out: dir });
    const j = r.json;
    const md = join(dir, '2027-知识产权-业务操作指引', '任务包.md');
    const csv = join(dir, '2027-知识产权-业务操作指引', '任务清单.csv');
    const bom = existsSync(csv) && readFileSync(csv).subarray(0, 3).toString('hex') === 'efbbbf';
    const mdText = existsSync(md) ? readFileSync(md, 'utf8') : '';
    断(j?.ok === true && existsSync(md) && existsSync(csv), 'POST /api/save → 写出 任务包.md + 任务清单.csv');
    断(bom, '导出的 CSV 带 UTF-8 BOM');
    断(mdText.includes('业务操作指引') && mdText.includes('powered by dwh'), '导出的 Markdown 含任务名与 dwh 徽章');
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
// 9) 404
{
  const r = await call('/dsh-legal-committee/api/nope');
  断(r.code === 404 && r.json?.ok === false, '未知路由 → 404');
}
// 10) 坏 JSON 不崩
{
  const r = await call('/dsh-legal-committee/api/generate', 'POST', '{这不是 JSON');
  断(r.code === 200 && r.json?.ok === true, '坏 JSON → 按空参数生成，服务不崩');
}

console.log(`\n  API 冒烟：通过 ${pass} · 失败 ${fail}`);
process.exit(fail ? 1 : 0);
