// External SL-123/SL-124 pantographs. Book pp. 186–187, fig. 152 gives the
// arrangement, not dimensions; the parked position and sizes are estimated from
// photographs 1408715, 511640 and 2078335. Coordinates are mm above ground and
// across the body (positive towards the door side).
export const frontWipers = {
  fidelity: 'photo',
  pivotZ: [590, -620],
  pivotY: 1365,
  bladeZ: [260, -990],
  bladeY: [1640, 2140],
  pivotSpacingMm: 42,
  // The arms pass over the upper bead of the moulding as they leave the spindles.
  pivotProudMm: 34,
  bladeWidthMm: 8,
  bladeDepthMm: 7,
} as const;
