import { createPlugin, pkgRootFrom } from '@deepwhale-cn/dsh-guard-core/plugin';
import { registerApi } from './api.js';

const base = createPlugin({
  name: 'legal-committee',
  pkgRoot: pkgRootFrom(import.meta.url),
  skillFile: 'skill/committee-workbench.md',
  binFile: 'bin/cli.mjs',
  description: '深鲸专委工作台：23 个全国律协专业委员会 × 5 类任务（年度计划/业务操作指引/案例评选/培训沙龙/立法建议），确定性生成任务清单、分工建议、季度排期与交付物清单，可导出 Markdown + CSV。',
  whenToUse: '当律师协会专业委员会要排年度计划、写业务操作指引、办案例评选、组织培训沙龙或起草立法建议，需要任务清单/分工/排期/交付物时使用；离线模板生成，不含真实人名与届次。',
});
export const name = base.name;
export const inject = [...base.inject, 'webServer'];
export function apply(ctx) {
  base.apply(ctx);
  try {
    if (ctx.webServer?.register) registerApi(ctx);
  } catch (e) {
    ctx.logger?.warn?.('[legal-committee] 面板出口注册失败: ' + (e?.message || e));
  }
}
