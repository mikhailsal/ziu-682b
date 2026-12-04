// Layer channels of three's Layers: one pass draws the objects whose channel is in the camera mask.
// Lights belong to every channel so every pass is lit.
import type { Camera, Light, Object3D } from 'three';

/** Opaque objects: the colour pass, the identifier pass, shadow casters. */
export const CHANNEL_OPAQUE = 1;
/** Closed bodies that the section closes with a cap (a subset of the opaque ones). */
export const CHANNEL_CUT = 2;
/** The first channel of the translucent layers; layer n uses CHANNEL_TRANSLUCENT + n. */
export const CHANNEL_TRANSLUCENT = 3;
/** Most translucent layers the channels allow. */
export const MAX_TRANSLUCENT_LAYERS = 8;

export const maskOf = (...channels: number[]): number =>
  channels.reduce((mask, channel) => mask | (1 << channel), 0);

/** Puts an object and its children into the opaque channel, and optionally into the cut one. */
export function assignOpaque(object: Object3D, capped: boolean): void {
  object.traverse((child) => {
    child.layers.set(CHANNEL_OPAQUE);
    if (capped) child.layers.enable(CHANNEL_CUT);
  });
}

/** Puts an object and its children into the channel of a translucent layer. */
export function assignTranslucent(object: Object3D, layerIndex: number): void {
  object.traverse((child) => {
    child.layers.set(CHANNEL_TRANSLUCENT + layerIndex);
  });
}

/** A light shines in every channel. */
export function lightEverywhere(light: Light): void {
  light.layers.enableAll();
}

/** Selects the channels one pass draws. */
export function applyChannels(camera: Camera, mask: number): void {
  camera.layers.mask = mask;
}
