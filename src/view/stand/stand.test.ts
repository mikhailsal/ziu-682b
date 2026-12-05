// The address of the stand and the numbers of a comparison sheet: a model shifted by a known amount
// shows that amount as its deviation from the drawing.
import { describe, expect, it } from 'vitest';
import { drawingViews, FORM_SHEET_IDS, formSheets, REBUILT_4409_NOTE } from '../../data/index';
import { drawnOutline, type Pt, type Tri } from '../../model/index';
import { Box3, Vector3 } from 'three';
import { EYE, PRESETS, eyeCamera, orbitBasis } from './cameras';
import { DEFAULT_SAMPLES, parseStandOptions, VIEW_PRESETS } from './options';
import { formatMm, linearMm, numberLines, scaleGap, sheetNumbers } from './sheetNumbers';

describe('parseStandOptions', () => {
  it('takes the defaults without parameters', () => {
    expect(parseStandOptions('')).toEqual({
      part: null,
      quality: 'high',
      view: null,
      mmPerPx: null,
      lines: true,
      sheet: null,
      commit: 'нет',
      samples: DEFAULT_SAMPLES,
    });
  });

  it('reads a part, a level, a preset, a scale and the reference lines', () => {
    const options = parseStandOptions(
      '?part=body.shell&quality=mobile&view=plan&mmPerPx=6.6&lines=0',
    );
    expect(options).toMatchObject({
      part: 'body.shell',
      quality: 'mobile',
      view: 'plan',
      mmPerPx: 6.6,
      lines: false,
    });
  });

  it('drops values it does not know', () => {
    const options = parseStandOptions(
      '?quality=ultra&view=diagonal&mmPerPx=-1&sheet=roof&commit=<b>&samples=https://example.org/',
    );
    expect(options).toMatchObject({ quality: 'high', view: null, mmPerPx: null, sheet: null });
    expect(options.commit).toBe('нет');
    expect(options.samples).toBe(DEFAULT_SAMPLES);
  });

  it('drops a samples address that names another host or climbs out of the page', () => {
    for (const samples of ['//example.org/', '//example.org/run', '../run', 'run/../..']) {
      expect(parseStandOptions(`?sheet=front&samples=${samples}`).samples).toBe(DEFAULT_SAMPLES);
    }
  });

  it('keeps a relative samples directory and a commit hash', () => {
    const options = parseStandOptions('?sheet=front&commit=98253b9-dirty&samples=run');
    expect(options).toMatchObject({ sheet: 'front', commit: '98253b9-dirty', samples: 'run/' });
  });
});

describe('camera presets', () => {
  const axes = (view: (typeof VIEW_PRESETS)[number]) => {
    const { right, up } = orbitBasis(PRESETS[view]);
    const round = (v: { x: number; y: number; z: number }) =>
      [v.x, v.y, v.z].map((value) => Math.round(value) + 0);
    return { right: round(right), up: round(up) };
  };

  it('shows the views as the drawing does', () => {
    // side: front on the right; front view: the right side on the left; rear view: on the right
    expect(axes('side-right')).toEqual({ right: [1, 0, 0], up: [0, 1, 0] });
    expect(axes('front')).toEqual({ right: [0, 0, -1], up: [0, 1, 0] });
    expect(axes('rear')).toEqual({ right: [0, 0, 1], up: [0, 1, 0] });
    // plan: front on the right, the right side at the bottom
    expect(axes('plan')).toEqual({ right: [1, 0, 0], up: [0, 0, -1] });
    expect(axes('left')).toEqual({ right: [-1, 0, 0], up: [0, 1, 0] });
  });

  it('stands at eye level off the nearest corner for the three-quarter views', () => {
    const box = new Box3(new Vector3(-3.5, 0.3, -1.25), new Vector3(8.4, 3.4, 1.25));
    const off = (camera: { position: Vector3 }, x: number, z: number) => {
      const dx = camera.position.x - x;
      const dz = camera.position.z - z;
      return {
        reach: Math.hypot(dx, dz),
        angle: (Math.atan2(Math.abs(dz), Math.abs(dx)) * 180) / Math.PI,
      };
    };
    const front = eyeCamera(box, PRESETS['front-right'].azimuth, 1.5);
    const rear = eyeCamera(box, PRESETS['rear-left'].azimuth, 1.5);
    expect(front.position.y).toBe(EYE.heightM);
    expect(front.fov).toBe(EYE.fovDeg);
    expect(front.position.x).toBeGreaterThan(8.4);
    expect(front.position.z).toBeGreaterThan(1.25);
    expect(rear.position.x).toBeLessThan(-3.5);
    expect(rear.position.z).toBeLessThan(-1.25);
    for (const [camera, x, z] of [
      [front, 8.4, 1.25],
      [rear, -3.5, -1.25],
    ] as const) {
      const { reach, angle } = off(camera, x, z);
      expect(reach).toBeCloseTo(EYE.cornerM, 6);
      expect(angle).toBeCloseTo(EYE.offAxisDeg, 6);
      // the body's corners all fall inside the frame
      for (const corner of [box.min, box.max, new Vector3(box.min.x, 1.4, box.max.z)]) {
        const p = corner.clone().project(camera);
        expect(Math.abs(p.x)).toBeLessThan(1);
        expect(Math.abs(p.y)).toBeLessThan(1);
      }
    }
  });
});

/** A wall standing on the outline of the plan from the road up to 2 m, moved across by `dz`. */
function planPrism(dz: number): Tri[] {
  const points = drawnOutline('plan').points;
  const tris: Tri[] = [];
  points.forEach(([x0, z0], i) => {
    const [x1, z1] = points[(i + 1) % points.length] ?? [x0, z0];
    const a = [x0, 0, z0 + dz] as const;
    const b = [x1, 0, z1 + dz] as const;
    const c = [x1, 2000, z1 + dz] as const;
    const d = [x0, 2000, z0 + dz] as const;
    tris.push({ points: [a, b, c], surface: 'wall' }, { points: [a, c, d], surface: 'wall' });
  });
  return tris;
}

describe('sheet numbers', () => {
  it('a model on the drawn outline deviates by almost nothing', () => {
    const numbers = sheetNumbers(planPrism(0), 'plan');
    for (const row of numbers.rows) expect(row.deviation?.maxMm ?? 0).toBeLessThan(0.5);
  });

  it('a model moved 40 mm across shows 40 mm on the plan sheet, both ways', () => {
    const numbers = sheetNumbers(planPrism(40), 'plan');
    for (const row of numbers.rows) {
      expect(row.deviation?.maxMm).toBeCloseTo(40, 0);
      expect(row.deviation?.meanMm).toBeLessThanOrEqual(40.01);
    }
    const lines = numberLines('plan', numbers);
    expect(lines[0]).toContain('наибольшее 40,0 мм');
    expect(lines[1]).toContain('наибольшее 40,0 мм');
    const worst: Pt | undefined = numbers.rows[1]?.deviation?.worst;
    expect(Math.abs(worst?.[1] ?? 0)).toBeCloseTo(1250, -1);
  });

  it('writes millimetres with a decimal comma', () => {
    expect(formatMm(8.449)).toBe('8,4 мм');
  });

  it('names where a render of one scale parts from the heights of the drawing', () => {
    const gap = scaleGap(drawingViews['side-right'].vertical);
    expect(gap?.levelMm).toBe(350);
    expect(gap?.gapMm).toBeCloseTo(22.5, 1);
    expect(gap?.gapPx).toBeCloseTo(3.5, 1);
    // the render puts the level of the skirt where its own scale has it, not where the drawing does
    expect(linearMm(drawingViews['side-right'].vertical, 518)).toBeCloseTo(350 + 22.5, 1);
    expect(scaleGap(drawingViews.plan.vertical)).toBeNull();
    expect(scaleGap(drawingViews.plan.horizontal)).toBeNull();
  });
});

describe('form samples', () => {
  it('every sheet is named once and each photo sheet has two machines at least', () => {
    expect(formSheets.map((sheet) => sheet.id)).toEqual([...FORM_SHEET_IDS]);
    for (const sheet of formSheets.filter((item) => item.kind === 'photos')) {
      expect(new Set(sheet.samples.map((sample) => sample.machine)).size).toBeGreaterThanOrEqual(2);
    }
  });

  it('a photograph of № 4409 carries the note of its rebuild', () => {
    const samples = formSheets.flatMap((sheet) => sheet.samples);
    const museum = samples.filter((sample) => sample.machine.includes('4409'));
    expect(museum.length).toBeGreaterThan(0);
    for (const sample of museum) expect(sample.note).toBe(REBUILT_4409_NOTE);
  });
});
