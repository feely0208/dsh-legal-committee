/** 深鲸专委工作台 · 宿主出口（面板后端）
 *
 * 四个出口：报版本、给选项、生成任务包、写文件到本地。
 * 生成在 lib/core.mjs：纯模板、确定性、不联网、不调模型。
 */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { generate, options, safeDirName } from './core.mjs';

const PKG_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROUTE = '/dsh-legal-committee';
const VERSION = (() => {
  try { return JSON.parse(readFileSync(join(PKG_ROOT, 'package.json'), 'utf8')).version || ''; }
  catch { return ''; }
})();

const 回 = (res, code, obj) => {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(body) });
  res.end(body);
};

const 读体 = async (req) => {
  const chunks = [];
  let size = 0;
  for await (const x of req) {
    size += x.length;
    if (size > 256 * 1024) return null; // 256KB 上限：这是表单，不该有上传体
    chunks.push(x);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text) return {};
  try { return JSON.parse(text); } catch { return {}; }
};

export function registerApi(ctx) {
  const handler = async (req, res) => {
    try {
      const u = new URL(req.url || '/', 'http://127.0.0.1');
      if (u.pathname === `${ROUTE}/api/info`) {
        const o = options();
        return 回(res, 200, {
          ok: true, version: VERSION, plugin: '@deepwhale-cn/dsh-legal-committee',
          committees: o.committees.length, tasks: o.tasks.length,
        });
      }
      if (u.pathname === `${ROUTE}/api/options`) {
        return 回(res, 200, { ok: true, version: VERSION, ...options() });
      }
      if (u.pathname === `${ROUTE}/api/generate` && req.method === 'POST') {
        const body = await 读体(req);
        if (body === null) return 回(res, 413, { ok: false, error: '请求体超过 256KB' });
        const r = generate(body && typeof body === 'object' ? body : {});
        if (!r.ok) return 回(res, r.code || 400, { ok: false, error: r.error });
        const { ok, csv, ...out } = r; // CSV 只在保存时落盘，不随生成返回
        return 回(res, 200, { ok: true, ...out });
      }
      if (u.pathname === `${ROUTE}/api/save` && req.method === 'POST') {
        const body = await 读体(req);
        if (body === null) return 回(res, 413, { ok: false, error: '请求体超过 256KB' });
        const r = generate(body && typeof body === 'object' ? body : {});
        if (!r.ok) return 回(res, r.code || 400, { ok: false, error: r.error });
        const base = String(body.out || '').trim() || join(homedir(), 'Desktop', '专委工作台');
        const dir = join(base, safeDirName(r));
        mkdirSync(dir, { recursive: true });
        const mdPath = join(dir, '任务包.md');
        const csvPath = join(dir, '任务清单.csv');
        writeFileSync(mdPath, r.markdown, 'utf8');
        writeFileSync(csvPath, r.csv, 'utf8'); // 已带 BOM
        return 回(res, 200, { ok: true, dir, files: [mdPath, csvPath], names: ['任务包.md', '任务清单.csv'] });
      }
      return 回(res, 404, { ok: false, error: 'not found' });
    } catch (e) {
      return 回(res, 500, { ok: false, error: e?.message || String(e) });
    }
  };
  ctx.webServer.register({ kind: 'prefix', path: ROUTE, handler });
}
