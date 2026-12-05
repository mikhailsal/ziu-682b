import { describe, expect, it } from 'vitest';
import type { Param } from '../core/quantity';
import { aliases } from '../aliases';
import { inventory } from '../inventory';
import { hatchMilestones, lookActions } from '../lookActions';
import { lookManifest } from '../lookManifest';
import { openQuestions } from '../openQuestions';
import { paramList } from '../params';
import { catalog, catalogById } from '../parts';
import type { CatalogPart } from '../parts/part';
import { plannedNodes } from '../plannedNodes';
import { productionChanges } from '../productionChanges';
import {
  checkAliases,
  checkCatalog,
  checkDerivedChains,
  checkDimensions,
  checkHatchMilestones,
  checkInventory,
  checkJoints,
  checkLaterMods,
  checkLookActions,
  checkManifest,
  checkOpenQuestions,
  checkParamClass,
  checkParamIds,
  checkParamOrigin,
  checkPressureKinds,
  checkProductionChanges,
  realCatalogInput,
  realLookInput,
  realParamInput,
  runDataChecks,
} from './index';

function must<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('нет записи');
  return value;
}

const sample = must(paramList[0]);
const withParam = (extra: Param) => {
  const input = realParamInput();
  return { ...input, entries: [...input.entries, { param: extra }] };
};
const withPart = (extra: CatalogPart) => ({ ...realCatalogInput(), catalog: [...catalog, extra] });
const paramMap = new Map(paramList.map((item) => [item.id, item]));

describe('data checks on the real data', () => {
  it('find no problems', () => {
    expect(runDataChecks().map((item) => item.message)).toEqual([]);
  });
});

describe('parameter checks on a broken record', () => {
  it('DATA001 a duplicate id', () => {
    expect(checkParamIds(withParam(sample))[0]).toMatchObject({
      code: 'DATA001',
      record: sample.id,
      field: 'id',
    });
  });
  it('DATA002 an unknown unit', () => {
    const bad = { ...sample, id: 'x.bad', unit: 'furlong' } as unknown as Param;
    expect(checkParamClass(withParam(bad))[0]).toMatchObject({ code: 'DATA002', field: 'unit' });
  });
  it('DATA003 a calibration without a target', () => {
    const bad = {
      ...sample,
      id: 'x.cal',
      kind: 'calibration',
      fidelity: 'reconstruction',
      target: '',
    } as unknown as Param;
    expect(checkParamOrigin(withParam(bad))[0]).toMatchObject({ code: 'DATA003', field: 'target' });
  });
  it('DATA004 a derived value stronger than its input', () => {
    const bad = {
      ...sample,
      id: 'x.der',
      kind: 'derived',
      from: ['door.leaf-open-angle'],
      formula: 'a',
      fidelity: 'document',
    } as unknown as Param;
    expect(checkDerivedChains(withParam(bad))[0]).toMatchObject({ code: 'DATA004' });
  });
  it('DATA005 a pressure without a kind', () => {
    const bad = { ...sample, id: 'x.p', unit: 'kgf/cm2' } as unknown as Param;
    expect(checkPressureKinds(withParam(bad))[0]).toMatchObject({ code: 'DATA005', record: 'x.p' });
  });
  it('DATA006 a dimension listed twice', () => {
    const input = realParamInput();
    const dim = input.entries.find((entry) => entry.subject !== undefined);
    expect(dim).toBeDefined();
    const found = checkDimensions({
      ...input,
      entries: [...input.entries, must(dim)],
    });
    expect(found[0]).toMatchObject({ code: 'DATA006' });
  });
});

describe('catalogue checks on a broken record', () => {
  it('DATA007 an empty title and a wrong movable mark', () => {
    const found = checkCatalog(
      withPart({ ...must(catalog[0]), id: 'x.bad', title: '', movable: true }),
    );
    expect(found.map((item) => item.field)).toEqual(expect.arrayContaining(['title', 'movable']));
    expect(found[0]?.code).toBe('DATA007');
  });
  it('DATA008 a joint without axis and pose', () => {
    const owner = must(catalog.find((item) => (item.joints?.length ?? 0) > 0));
    const first = {
      ...must(owner.joints?.[0]),
    } as Record<string, unknown>;
    delete first.axis;
    delete first.pose;
    const broken = { ...owner, joints: [first] } as unknown as CatalogPart;
    const found = checkJoints({ ...realCatalogInput(), catalog: [broken] });
    expect(found.some((item) => item.code === 'DATA008' && item.field === 'axis')).toBe(true);
  });
});

describe('look checks on a broken record', () => {
  it('DATA009 an action over an unknown part', () => {
    const action = { ...must(lookActions[0]), part: 'x.none' };
    expect(checkLookActions({ ...realLookInput(), actions: [action] })[0]).toMatchObject({
      code: 'DATA009',
      field: 'part',
    });
  });
  it('DATA010 a hatch milestone that differs from the expected one', () => {
    const hatch = {
      ...must(hatchMilestones[0]),
      opens: '6' as const,
    };
    const found = checkHatchMilestones({ ...realLookInput(), hatches: [hatch] });
    expect(found[0]).toMatchObject({ code: 'DATA010', field: 'opens' });
  });
  it('DATA011 a manifest with an unknown part', () => {
    const stage = { stage: 'form' as const, title: 'x', parts: ['x.none'], joints: [] };
    expect(checkManifest(realLookInput(), [stage])[0]).toMatchObject({
      code: 'DATA011',
      field: 'parts',
    });
  });
});

describe('content checks on a broken record', () => {
  const base = {
    inventory,
    closed: '0' as const,
    catalogIds: new Set(catalogById.keys()),
    manifest: lookManifest,
    existing: new Set<string>(),
    plannedNodes,
  };
  it('DATA012 a wrong count of lessons', () => {
    const broken = { ...inventory, lessons: inventory.lessons.slice(1) };
    expect(checkInventory({ ...base, inventory: broken })[0]).toMatchObject({
      code: 'DATA012',
      record: 'lessons',
    });
  });
  it('DATA012 a closed milestone without the item in the build', () => {
    const found = checkInventory({ ...base, closed: 'К' });
    expect(found.some((item) => item.code === 'DATA012' && item.field === 'since')).toBe(true);
  });
  it('DATA013 a later modification with an unknown node', () => {
    const input = {
      laterMods: [{ feature: 'Что-то', node: 'x.none' }],
      catalog,
      unitIds: new Set<string>(),
      plannedNodes,
    };
    expect(checkLaterMods(input)[0]).toMatchObject({ code: 'DATA013', field: 'node' });
  });
  it('DATA014 a single-source change that claims a photo', () => {
    const entry = {
      ...must(productionChanges[0]),
      singleSource: true,
      fidelity: 'photo' as const,
    };
    expect(checkProductionChanges([entry])[0]).toMatchObject({
      code: 'DATA014',
      field: 'singleSource',
    });
  });
  it('DATA015 a question linked to a parameter above reconstruction', () => {
    const strong = must(paramList.find((item) => item.fidelity === 'document'));
    const question = {
      ...must(openQuestions[0]),
      links: { params: [strong.id] },
    };
    const found = checkOpenQuestions({
      questions: [question],
      params: paramMap,
      parts: catalogById,
    });
    expect(found[0]).toMatchObject({ code: 'DATA015', field: 'links.params' });
  });
  it('DATA016 an alias to nowhere', () => {
    const found = checkAliases({ ...aliases, 'old.name': 'new.none' }, new Set());
    expect(found[0]).toMatchObject({ code: 'DATA016', record: 'old.name' });
  });
});
