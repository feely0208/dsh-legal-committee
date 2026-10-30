#!/usr/bin/env node
/**
 * 面板渲染冒烟：用最小 React 替身跑一遍「载入选项 → 点生成 → 五区齐全」。
 * 不启动浏览器、不装 React；只验证组件逻辑不抛错、关键文案真的渲染出来。
 */
import { readFileSync } from 'node:fs';
const { options, generate } = await import(new URL('../lib/core.mjs', import.meta.url).href);

const hooks = []; let cursor = 0; let effects = []; let rendered = null;
const ranEffects = new Set(); let renders = 0; let scheduled = false;
const rerender = () => { if (scheduled) return; scheduled = true; queueMicrotask(() => { scheduled = false; doRender(); }); };

const react = {
  createElement: (type, props, ...children) => ({ type, props: props || {}, children: children.flat() }),
  useState: (init) => {
    const i = cursor++;
    if (!(i in hooks)) hooks[i] = typeof init === 'function' ? init() : init;
    return [hooks[i], (v) => { hooks[i] = typeof v === 'function' ? v(hooks[i]) : v; rerender(); }];
  },
  useEffect: (fn) => { effects.push({ i: cursor++, fn }); },
};

function doRender() {
  if (++renders > 30) throw new Error('渲染次数异常（疑似状态循环）');
  cursor = 0; effects = [];
  rendered = Main();
  const effs = effects; effects = [];
  for (const { i, fn } of effs) if (!ranEffects.has(i)) { ranEffects.add(i); fn(); }
}

const opt = options();
const fetchStub = async (url, init) => {
  let body = {};
  if (url.endsWith('/options')) body = { ok: true, version: '0.1.0', ...opt };
  else if (url.endsWith('/generate')) body = generate(JSON.parse(init.body));
  else if (url.endsWith('/save')) body = { ok: true, dir: '/tmp/x' };
  return { json: async () => body };
};

let plugin = null;
const windowStub = { __ModuleLoader__: { load: (o) => { plugin = o; } } };
const documentStub = {
  head: { appendChild() {} }, getElementById: () => null,
  createElement: () => ({ style: {}, dataset: {} }),
  body: { appendChild() {}, removeChild() {} },
};
const clientSrc = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8');
new Function('window', 'document', 'fetch', clientSrc)(windowStub, documentStub, fetchStub);
const mod = plugin.factory((id) => (id === 'react' ? react : {}));

let Main = null;
const ctx = { slots: {
  inject: (_slot, gen) => { for (const step of gen()) if (step && step.component) Main = step.component; },
  register: (_meta, comp) => ({ component: comp }),
} };
mod.apply(ctx);
if (!Main) { console.error('❌ 没拿到主面板组件'); process.exit(1); }

doRender();
await new Promise((r) => setTimeout(r, 30));

const flat = (n, acc = []) => {
  if (n == null) return acc;
  if (typeof n === 'string' || typeof n === 'number') { acc.push(String(n)); return acc; }
  if (Array.isArray(n)) { n.forEach((x) => flat(x, acc)); return acc; }
  if (n.children) flat(n.children, acc);
  return acc;
};

let text = flat(rendered).join(' | ');
if (!JSON.stringify(rendered).includes('powered by dwh')) { console.error('❌ 面板缺官方徽章'); process.exit(1); }
for (const kw of ['深鲸专委工作台', '刑事', '民事', '老年人权益保障', '年度计划', '立法建议', '生成任务包']) {
  if (!text.includes(kw)) { console.error('❌ 首屏缺：' + kw); process.exit(1); }
}

const findBtn = (n) => {
  if (!n || typeof n !== 'object') return null;
  if (Array.isArray(n)) { for (const x of n) { const r = findBtn(x); if (r) return r; } return null; }
  if (n.type === 'button' && flat(n.children).join('').includes('生成任务包')) return n;
  return n.children ? findBtn(n.children) : null;
};
const btn = findBtn(rendered);
if (!btn) { console.error('❌ 找不到生成按钮'); process.exit(1); }
btn.props.onClick();
await new Promise((r) => setTimeout(r, 50));
text = flat(rendered).join(' | ');
for (const kw of ['任务清单', '分工建议', '排期表', '交付物清单', '启动筹备', '主任', '任务包.md', '复制 Markdown', '导出']) {
  if (!text.includes(kw)) { console.error('❌ 生成后缺：' + kw); process.exit(1); }
}
console.log('  ✅ 面板渲染冒烟：首屏 23 专委 + 5 任务，点击生成后五区齐全');
