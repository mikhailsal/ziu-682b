// The probe report as plain text: the table, then the numbers. The same text goes to the page and to
// the console of the full-size command.
import type { ProbeReport } from './run';
import { formatTable } from './table';

export const MB = (bytes: number): string => `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
const ms = (value: number): string => `${value.toFixed(1)} мс`;

export function formatReport(report: ProbeReport, withPoints: boolean): string {
  const { options, memory, frame, pick } = report;
  const lines = [
    'ПРОБА ОТРИСОВКИ (задача К.1). Не проверено на настоящей графике.',
    `Окно ${String(options.width)}x${String(options.height)}, масштаб сцены ${String(options.scale)}`,
    `Браузер: ${report.userAgent}`,
    `Возможности: ${JSON.stringify(report.capabilities)}`,
    '',
    formatTable(report.rows, withPoints),
    '',
    `Треугольников в сцене: ${String(report.triangles)}; пакетов слоёв: ${String(report.layerBatches)}; деталей узлов: ${String(report.detailObjects)}; объектов вне кадра: ${String(report.outsideObjects)}`,
    'Вызовы отрисовки сцены (цветовые проходы) и всего за кадр, проходы:',
    ...report.views.map(
      (view) =>
        `  ${view.view} / ${view.mode}: сцена ${String(view.sceneCalls)}, тени +${String(view.shadowCalls)}, всего ${String(view.calls)}, проходов ${String(view.passes)}, треугольников сцены ${String(view.sceneTriangles)}`,
    ),
    `Худший кадр (разрез, три прозрачных слоя, выбранный узел, движение, тени), ${String(frame.frames)} кадров: медиана ${ms(frame.medianMs)}, p95 ${ms(frame.p95Ms)}, проходов ${String(frame.passes)}, вызовов ${String(frame.calls)}`,
    `Память, оценка: всего ${MB(memory.mobile.total)} из ${MB(memory.limits.mobile)} (без BVH ${MB(memory.withoutBvh.total)})`,
    `  геометрия ${MB(memory.mobile.geometry)} (детали отдельно ${MB(memory.detailsSeparateBytes)}, слитые ${MB(memory.detailsMergedBytes)}; слои как уникальные детали ${MB(memory.uniqueLayerBytes)}; буферы пакетов пробы ${MB(memory.batchBufferBytes)})`,
    `  текстуры пакетов ${MB(memory.mobile.batchTextures)}, BVH ${MB(memory.mobile.bvh)}, карты теней ${MB(memory.mobile.shadowMaps)}`,
    ...memory.mobile.targets.map((target) => `  цель ${target.name}: ${MB(target.bytes)}`),
    `Выбор: ${String(pick.points)} точек, с попаданием ${String(pick.hits)}, совпало ${String(pick.agree)}, разошлось ${String(pick.disagree)} (у границы, ответ луча среди 3x3 пикселей: ${String(pick.edge)}; тонкая деталь, ответ луча даёт проход 1024x576: ${String(pick.fineResolved)})`,
    `  луч: построение BVH ${ms(pick.bvhBuildMs)}, медиана ${ms(pick.rayMedianMs)}, p95 ${ms(pick.rayP95Ms)}`,
    ...pick.examples.map((example) => `  расхождение ${example}`),
    `  проход идентификаторов: ${ms(pick.idPassMs)} с чтением, чтение пикселя ${pick.idLookupUs.toFixed(2)} мкс`,
  ];
  return lines.join('\n');
}
