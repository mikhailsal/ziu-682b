// Features of later modifications В and Г that the model of the 682Б must not show (plan, section 3.1).
// Each is named in the block «Не путать с поздними модификациями» of the card of the node of the 682Б in
// which it appeared or beside which it stands. The node is a catalogue record, a unit of the inventory
// or a planned node; a catalogue record named here must carry a non-empty block `laterMods`.
export interface LaterMod {
  readonly feature: string;
  /** The node of the 682Б whose card names the feature. */
  readonly node: string;
}

export const laterMods: readonly LaterMod[] = [
  { feature: 'Пневматический привод дверей и резервуар дверного привода', node: 'doors.drive' },
  { feature: 'Пружинные энергоаккумуляторы стояночного тормоза', node: 'brakes.parking-drive' },
  { feature: 'Двухсекционный тормозной кран и защитные клапаны контуров', node: 'brakes.valve' },
  { feature: 'Осушитель воздуха', node: 'pneumo.water-separator' },
  { feature: 'Статический преобразователь вместо мотор-генератора', node: 'aux.motor-generator' },
  { feature: 'Пускотормозные резисторы на крыше', node: 'traction.resistor-box-kf51g' },
  { feature: 'Групповой контроллер на крыше', node: 'traction.group-controller' },
  { feature: 'Двигатель ДК-213', node: 'traction.motor' },
  { feature: 'Устройство контроля изоляции', node: 'cab.contactor-panel' },
  { feature: 'Поднятая задняя площадка', node: 'body.base' },
];
