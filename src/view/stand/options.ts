// The address of the parts stand (plan, section 7.6): stand.html?part=<id>&quality=&view=&mmPerPx=
// &lines=&look=&niche=, ?stage=<id> for the parts of an acceptance stage on the accepted shell, or
// ?sheet=<id>&commit=&samples= for a comparison sheet. Pure: the unit tests read it.
import {
  FORM_SHEET_IDS,
  FRONT_SHEET_IDS,
  NICHE_FORMS,
  type FormSheetId,
  type FrontSheetId,
  type NicheForm,
} from '../../data/index';
import { QUALITY_LEVELS, type QualityLevel } from '../../model/index';
import { LOOKS, type Look } from '../look/materials';

/** The acceptance stages the stand assembles from their parts. */
export const STAND_STAGES = ['front'] as const;
export type StandStage = (typeof STAND_STAGES)[number];

export const SHEET_IDS = [...FORM_SHEET_IDS, ...FRONT_SHEET_IDS] as const;

/** Camera presets: orthographic views of the drawing and of the left side and roof, two perspectives. */
export const VIEW_PRESETS = [
  'side-right',
  'front',
  'rear',
  'plan',
  'left',
  'top',
  'front-right',
  'rear-left',
] as const;
export type ViewPreset = (typeof VIEW_PRESETS)[number];

export interface StandOptions {
  readonly part: string | null;
  /** The parts of an acceptance stage together, on the accepted shell. */
  readonly stage: StandStage | null;
  /** null: the matte look for the shell, the finished look for everything else. */
  readonly look: Look | null;
  readonly quality: QualityLevel;
  /** null: a free perspective orbit. */
  readonly view: ViewPreset | null;
  /** The scale of an orthographic preset, millimetres per CSS pixel; null fits the part. */
  readonly mmPerPx: number | null;
  /** The road line and the two wheel axes as thin reference lines. */
  readonly lines: boolean;
  /** The reading of the headlamp recess: the model as it stands, or the tray beside it. */
  readonly niche: NicheForm;
  readonly sheet: FormSheetId | FrontSheetId | null;
  /** The short commit hash a sheet carries; set by npm run shots. */
  readonly commit: string;
  /** Where a sheet reads its samples from, relative to the page. */
  readonly samples: string;
}

export const DEFAULT_SAMPLES = './__samples/';

function oneOf<T extends string>(list: readonly T[], value: string | null): T | null {
  return list.find((item) => item === value) ?? null;
}

function positive(value: string | null): number | null {
  if (value === null || value.trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

/** A relative address of the same site only: a sheet never reads samples from elsewhere. */
function samplesBase(value: string | null): string {
  // two leading slashes name another host, however the rest reads
  const elsewhere = value?.startsWith('//') === true || value?.includes('..') === true;
  if (value === null || elsewhere || !/^\.?\/?[\w./-]*$/u.test(value)) {
    return DEFAULT_SAMPLES;
  }
  return value.endsWith('/') ? value : `${value}/`;
}

export function parseStandOptions(search: string): StandOptions {
  const params = new URLSearchParams(search);
  const part = params.get('part');
  const commit = params.get('commit') ?? '';
  return {
    part: part === null || part === '' ? null : part,
    stage: oneOf(STAND_STAGES, params.get('stage')),
    look: oneOf(LOOKS, params.get('look')),
    quality: oneOf(QUALITY_LEVELS, params.get('quality')) ?? 'high',
    view: oneOf(VIEW_PRESETS, params.get('view')),
    mmPerPx: positive(params.get('mmPerPx')),
    lines: !['0', 'false', 'no'].includes(params.get('lines') ?? ''),
    niche: oneOf(NICHE_FORMS, params.get('niche')) ?? 'funnel',
    sheet: oneOf(SHEET_IDS, params.get('sheet')),
    commit: /^[0-9a-f]{4,40}(?:-dirty)?$/u.test(commit) ? commit : 'нет',
    samples: samplesBase(params.get('samples')),
  };
}
