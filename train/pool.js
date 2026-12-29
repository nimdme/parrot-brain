/* Scores many networks at once, on several processor cores.
 *
 *   const pool = createPool(6);
 *   const totals = await pool.scores([weightsA, weightsB], seeds); // numbers, 0..100
 *   pool.close();
 *
 * It uses makeBrain from mind.js. */
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

export function createPool(size = 6) {
  const waiting = [];
  const idle = [];
  const all = Array.from({ length: size }, () => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: 'pool' });
    worker.on('message', (m) => {
      const job = worker.job;
      worker.job = null;
      idle.push(worker);
      m.error ? job.no(new Error(m.error)) : job.yes(m.total);
      next();
    });
    worker.on('error', (e) => {
      worker.job?.no(e);
    });
    idle.push(worker);
    return worker;
  });
  function next() {
    while (idle.length && waiting.length) {
      const worker = idle.pop();
      worker.job = waiting.shift();
      worker.postMessage(worker.job.data);
    }
  }
  return {
    scores: (list, seeds, seconds = 60) =>
      Promise.all(
        list.map(
          (weights) =>
            new Promise((yes, no) => {
              waiting.push({ data: { weights: Float64Array.from(weights), seeds, seconds }, yes, no });
              next();
            }),
        ),
      ),
    close: () => all.forEach((w) => w.terminate()),
  };
}

if (!isMainThread) {
  const { makeBrain } = await import('../src/mind.js');
  const { score } = await import('./score.js');
  parentPort.on('message', ({ weights, seeds, seconds }) => {
    try {
      parentPort.postMessage({ total: score(makeBrain(weights), seeds, seconds).total });
    } catch (e) {
      parentPort.postMessage({ error: String(e?.stack ?? e) });
    }
  });
}
