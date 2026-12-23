import { T } from './i18n.js';
import { toast } from './ui.js';

// Run a ps script, mark the page busy, return data (or null on failure/cancel)
export function run(ctx, pageId, script, args = [], onEvent) {
  ctx.busy(pageId, true);
  const job = window.api.run(script, args, onEvent);
  const promise = job.promise.then((r) => {
    if (r.cancelled) return null;
    if (!r.ok) {
      console.error(script, r);
      const why = (r.stderr || '').split('\n').find((l) => l.trim()) || T('код ', 'exit code ') + r.code;
      toast(T(`Не удалось выполнить ${script}: ${why}`, `${script} failed: ${why}`), 'critical', 7000);
      window.api.notify({ title: T('Не получилось', 'Something failed'), body: `${script}: ${why}`, page: pageId, warn: true });
      return null;
    }
    return r.data;
  }).finally(() => ctx.busy(pageId, false));
  return { promise, cancel: job.cancel };
}
