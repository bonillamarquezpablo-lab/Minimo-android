'use strict';
(function attachWorldStartupCoordinator(root) {
  const now = () => {
    try { return root.performance && typeof root.performance.now === 'function' ? root.performance.now() : Date.now(); }
    catch (_) { return Date.now(); }
  };
  let latest = Object.freeze({ status: 'idle', startedAt: null, finishedAt: null, currentStep: null, steps: [], error: null });

  function snapshot() {
    return {
      status: latest.status,
      startedAt: latest.startedAt,
      finishedAt: latest.finishedAt,
      durationMs: latest.durationMs ?? null,
      currentStep: latest.currentStep,
      steps: latest.steps.map(step => ({ ...step })),
      error: latest.error
    };
  }

  function publish(onProgress) {
    if (typeof onProgress !== 'function') return;
    try { onProgress(snapshot()); } catch (_) { /* Diagnostics must never break startup. */ }
  }

  async function run(steps, options = {}) {
    if (!Array.isArray(steps) || steps.length === 0) throw new TypeError('World startup requires at least one preparation step.');
    if (latest.status === 'running') throw new Error('World startup coordinator is already running.');
    const startedAt = now();
    const records = [];
    const onProgress = options.onProgress;
    latest = { status: 'running', startedAt, finishedAt: null, durationMs: null, currentStep: null, steps: records, error: null };
    publish(onProgress);

    for (const step of steps) {
      if (!step || typeof step.id !== 'string' || typeof step.run !== 'function') {
        latest.status = 'failed';
        latest.error = 'Every world startup step requires a stable id and run function.';
        latest.finishedAt = now();
        latest.durationMs = Math.max(0, latest.finishedAt - startedAt);
        publish(onProgress);
        throw new TypeError(latest.error);
      }
      const record = { id: step.id, label: String(step.label || step.id), status: 'pending', startedAt: null, finishedAt: null, durationMs: null, result: null, error: null };
      records.push(record);
      if (step.enabled === false) {
        record.status = 'skipped';
        record.finishedAt = now();
        record.durationMs = 0;
        latest.currentStep = step.id;
        publish(onProgress);
        continue;
      }

      record.status = 'running';
      record.startedAt = now();
      latest.currentStep = step.id;
      publish(onProgress);
      let timer = null;
      const timeoutMs = Math.max(1000, Number(step.timeoutMs || options.stepTimeoutMs || 180000));
      try {
        const controller = typeof root.AbortController === 'function' ? new root.AbortController() : null;
        const work = Promise.resolve().then(() => step.run({ id: step.id, startedAt: record.startedAt, signal: controller ? controller.signal : undefined }));
        const timeout = new Promise((_, reject) => {
          timer = root.setTimeout(() => {
            const timeoutError = new Error('Step timed out after ' + timeoutMs + ' ms: ' + step.id);
            if (controller && !controller.signal.aborted) controller.abort(timeoutError);
            reject(timeoutError);
          }, timeoutMs);
        });
        record.result = await Promise.race([work, timeout]);
        if (typeof step.validate === 'function' && step.validate(record.result) !== true) {
          throw new Error('World startup step did not satisfy its acceptance check: ' + step.id);
        }
        record.status = 'ready';
        record.finishedAt = now();
        record.durationMs = Math.max(0, record.finishedAt - record.startedAt);
      } catch (error) {
        record.status = 'failed';
        record.finishedAt = now();
        record.durationMs = Math.max(0, record.finishedAt - record.startedAt);
        record.error = String(error && error.message || error).slice(0, 500);
        latest.status = 'failed';
        latest.finishedAt = record.finishedAt;
        latest.durationMs = Math.max(0, latest.finishedAt - startedAt);
        latest.error = { step: step.id, message: record.error };
        publish(onProgress);
        throw error;
      } finally {
        if (timer !== null) root.clearTimeout(timer);
      }
      publish(onProgress);
    }

    latest.status = 'ready';
    latest.currentStep = null;
    latest.finishedAt = now();
    latest.durationMs = Math.max(0, latest.finishedAt - startedAt);
    publish(onProgress);
    return snapshot();
  }

  const api = Object.freeze({ run, snapshot });
  if (root) root.ELSNWorldStartupCoordinator = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
