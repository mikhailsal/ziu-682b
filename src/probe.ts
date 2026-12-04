// Entry of the service page probe.html (task K.1): runs the render probe and shows its report.
// The page exists on the dev server and in the test build only. Query: scale, frames, points, w, h.
import { DEFAULT_OPTIONS, formatReport, runProbe } from './view/index';
import type { ProbeReport } from './view/index';

interface ProbeWindow extends Window {
  __ziuProbe?: { report?: ProbeReport; text?: string; error?: string };
}

function numberParam(params: URLSearchParams, name: string, fallback: number): number {
  const value = Number(params.get(name));
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

async function main(): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  const canvas = document.querySelector('canvas');
  const output = document.querySelector('pre');
  if (canvas === null || output === null) throw new Error('probe.html has no canvas or pre');
  const state: NonNullable<ProbeWindow['__ziuProbe']> = {};
  (window as ProbeWindow).__ziuProbe = state;
  try {
    const report = await runProbe(canvas, {
      scale: numberParam(params, 'scale', DEFAULT_OPTIONS.scale),
      frames: numberParam(params, 'frames', DEFAULT_OPTIONS.frames),
      pickPoints: numberParam(params, 'points', DEFAULT_OPTIONS.pickPoints),
      width: numberParam(params, 'w', DEFAULT_OPTIONS.width),
      height: numberParam(params, 'h', DEFAULT_OPTIONS.height),
    });
    state.report = report;
    state.text = formatReport(report, true);
    output.textContent = state.text;
    document.body.dataset.probe = 'done';
  } catch (error) {
    state.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
    output.textContent = state.error;
    document.body.dataset.probe = 'failed';
  }
}

void main();
