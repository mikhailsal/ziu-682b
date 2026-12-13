// The sun of a scan. A photograph taken in direct sun shows cast shadows; the stand lights the
// model from the same side, so the shadows of the two can be compared. The angles are estimates
// read from the shadows of the frame, not measurements: the stand lets the viewer move the sun.
import { Vector3 } from 'three';
import { SUN_DIRECTION } from '../../look/environment';

export interface SunAngles {
  /** Degrees around the vertical, from straight ahead of the vehicle towards its door side. */
  readonly azimuth: number;
  /** Degrees above the road. */
  readonly elevation: number;
}

export interface PlateSun extends SunAngles {
  /** How far either angle may be off, degrees: the judgement of the one who read the shadows. */
  readonly within: number;
  /** The shadows of the frame the estimate is read from; never those of the headlamp recess. */
  readonly basis: string;
}

/** The limits of the two sliders of the stand, degrees. */
export const ELEVATION_RANGE = [2, 88] as const;
export const AZIMUTH_RANGE = [-180, 180] as const;

/** From the model towards the sun, in the axes of the model: X ahead, Y up, Z to the door side. */
export function sunDirection({ azimuth, elevation }: SunAngles): Vector3 {
  const a = (azimuth * Math.PI) / 180;
  const e = (elevation * Math.PI) / 180;
  return new Vector3(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a));
}

export function sunAngles(direction: Vector3): SunAngles {
  const unit = direction.clone().normalize();
  return {
    azimuth: (Math.atan2(unit.z, unit.x) * 180) / Math.PI,
    elevation: (Math.asin(unit.y) * 180) / Math.PI,
  };
}

/** The sun of the stand itself, for a frame without an estimate. */
export const STAND_SUN: SunAngles = sunAngles(SUN_DIRECTION);

/**
 * By the file of the scan. A frame has a row only when direct sun falls on its front and a shadow
 * away from the headlamp recesses can be read: the recesses are what the shadows are compared
 * for, so no estimate leans on them. The other frames were looked at and have none: the light is
 * overcast or diffuse (651969, tp164339, 441163, 2113247, 882936, 631786 and 631787 among them),
 * the shadows on the road say the front stands in its own shade (tp650917, 640494), or the front
 * is too small to read (837876).
 */
export const PLATE_SUN: Readonly<Record<string, PlateSun>> = {
  '1461072.jpg': {
    azimuth: 58,
    elevation: 27,
    within: 6,
    basis: 'тени обоих подфарников на панели: длина и наклон, сверено с тенью модели',
  },
  '511640.jpg': {
    azimuth: 40,
    elevation: 55,
    within: 10,
    basis: 'тень бампера на асфальте через камеру кадра и тень подфарника',
  },
  '1236372.jpg': {
    azimuth: 58,
    elevation: 48,
    within: 5,
    basis: 'тень кузова на асфальте: угол и кромка крыши, через камеру кадра',
  },
  'tp564095.jpg': {
    azimuth: 40,
    elevation: 58,
    within: 12,
    basis: 'короткая тень подфарника; тень кузова не выходит из-под него на сторону дверей',
  },
};

/** The line under the sliders: where the estimate of a frame comes from. */
export function sunNote(file: string): string {
  const known = PLATE_SUN[file];
  if (known === undefined) {
    return 'Для этого кадра солнце не оценено: небо пасмурное или тени не читаются. Ползунки ставят его вручную.';
  }
  return `Оценка по теням, ±${String(known.within)}°: ${known.basis}.`;
}
