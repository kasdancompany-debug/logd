/**
 * Starter templates. Everything is editable after onboarding.
 * Temperature ranges are common starting points (e.g. Ontario's O. Reg. 493/17 uses ≤4°C cold
 * holding and ≥60°C hot holding) — they are NOT a statement of what your jurisdiction requires.
 */

export type TemplateUnit = { name: string; kind: "fridge" | "freezer" | "hot" | "other"; checkTimes: string[] };
export type TemplateList = {
  name: string;
  category: "opening" | "closing" | "cleaning" | "shift" | "maintenance";
  frequency: "daily" | "weekly" | "monthly";
  dueTime: string;
  dueDay?: number;
  items: (string | { label: string; photo: true })[];
};
export type Template = { id: string; name: string; blurb: string; units: TemplateUnit[]; lists: TemplateList[] };

export const DEFAULT_RANGES: Record<TemplateUnit["kind"], { minC: number | null; maxC: number | null }> = {
  fridge: { minC: 0, maxC: 4 },
  freezer: { minC: null, maxC: -18 },
  hot: { minC: 60, maxC: null },
  other: { minC: null, maxC: null },
};

const AM_PM = ["09:00", "15:00"];

const opening = (extra: string[] = []): TemplateList => ({
  name: "Opening checklist",
  category: "opening",
  frequency: "daily",
  dueTime: "08:00",
  items: [
    "Handwashing sinks stocked (soap, paper towel, warm water)",
    "Sanitizer buckets/bottles mixed and test-strip checked",
    "Food contact surfaces cleaned and sanitized",
    "Check date labels — discard anything expired",
    "No signs of pests",
    "Staff fit for work (no illness symptoms)",
    ...extra,
  ],
});

const closing = (extra: string[] = []): TemplateList => ({
  name: "Closing checklist",
  category: "closing",
  frequency: "daily",
  dueTime: "21:00",
  items: [
    "All perishables covered, labelled and dated",
    "Food contact surfaces cleaned and sanitized",
    "Floors swept and mopped",
    "Garbage and recycling taken out",
    ...extra,
    "Walk-in / fridge doors fully closed",
    { label: "Back door locked", photo: true },
  ],
});

const weeklyClean = (items: string[]): TemplateList => ({
  name: "Weekly deep clean",
  category: "cleaning",
  frequency: "weekly",
  dueTime: "21:00",
  dueDay: 7,
  items,
});

const monthlyMaint = (items: string[]): TemplateList => ({
  name: "Monthly equipment maintenance",
  category: "maintenance",
  frequency: "monthly",
  dueTime: "17:00",
  dueDay: 1,
  items: [...items, "Check fridge/freezer door gaskets for tears", "Verify probe thermometer in ice water (0°C ± 1°C)"],
});

export const TEMPLATES: Template[] = [
  {
    id: "cafe",
    name: "Café & coffee shop",
    blurb: "Espresso bar, milk fridges, pastry display",
    units: [
      { name: "Milk fridge", kind: "fridge", checkTimes: AM_PM },
      { name: "Pastry display case", kind: "fridge", checkTimes: AM_PM },
      { name: "Back fridge", kind: "fridge", checkTimes: AM_PM },
      { name: "Freezer", kind: "freezer", checkTimes: ["09:00"] },
    ],
    lists: [
      opening(["Espresso machine warmed up and flushed", "Grinders dialled in"]),
      {
        name: "Mid-day check",
        category: "shift",
        frequency: "daily",
        dueTime: "13:00",
        items: ["Washrooms checked and restocked", "Milk jugs and steam wands cleaned", "Condiment bar wiped and refilled"],
      },
      closing(["Espresso machine backflushed", "Steam wands purged and soaked", "Grinder hoppers emptied and wiped"]),
      weeklyClean([
        "Clean inside of all fridges",
        "Descale kettle and hot water tower",
        "Clean behind and under equipment",
        "Wash walls and splash guards",
      ]),
      monthlyMaint(["Replace espresso machine group gaskets if worn", "Check water filter date"]),
    ],
  },
  {
    id: "bakery",
    name: "Bakery & donut shop",
    blurb: "Fryers, proofers, display cases",
    units: [
      { name: "Walk-in fridge", kind: "fridge", checkTimes: AM_PM },
      { name: "Display case", kind: "fridge", checkTimes: AM_PM },
      { name: "Filling / cream fridge", kind: "fridge", checkTimes: AM_PM },
      { name: "Freezer", kind: "freezer", checkTimes: ["09:00"] },
    ],
    lists: [
      opening(["Fryer oil checked (colour, smell, level)", "Proofer cleaned and at temperature", "Allergen labels on display items"]),
      closing(["Fryer turned off and covered", "Mixers and attachments washed", "Bench scrapers and sheet pans washed"]),
      weeklyClean(["Filter fryer oil", "Clean inside of all fridges", "Clean proofer interior", "Deep clean mixers"]),
      monthlyMaint(["Inspect fryer thermostat accuracy", "Clean condenser coils on fridges"]),
    ],
  },
  {
    id: "restaurant",
    name: "Restaurant",
    blurb: "Quick-service or full-service kitchen",
    units: [
      { name: "Walk-in cooler", kind: "fridge", checkTimes: AM_PM },
      { name: "Line fridge", kind: "fridge", checkTimes: AM_PM },
      { name: "Walk-in freezer", kind: "freezer", checkTimes: ["09:00"] },
      { name: "Hot holding", kind: "hot", checkTimes: ["12:00", "18:00"] },
    ],
    lists: [
      opening(["Dish machine at temperature and sanitizer level checked", "Line stocked and labelled"]),
      closing(["Grill and flat-top scraped and cleaned", "Hood filters wiped", "Dish machine drained and cleaned"]),
      weeklyClean(["Deep clean fryers", "Clean walk-in shelving", "Delime dish machine", "Clean hood filters"]),
      monthlyMaint(["Inspect hood suppression tag date", "Clean ice machine"]),
    ],
  },
  {
    id: "foodtruck",
    name: "Food truck",
    blurb: "Compact setup, generator, water tanks",
    units: [
      { name: "Under-counter fridge", kind: "fridge", checkTimes: AM_PM },
      { name: "Freezer", kind: "freezer", checkTimes: ["09:00"] },
      { name: "Hot holding", kind: "hot", checkTimes: ["12:00", "17:00"] },
    ],
    lists: [
      opening(["Fresh water tank filled", "Grey water tank empty", "Propane and generator checked", "Fire extinguisher in place"]),
      closing(["Grey water emptied at approved site", "Fryer oil stored safely", "All surfaces sanitized"]),
      weeklyClean(["Clean water tanks", "Deep clean fryer", "Clean exterior serving window"]),
      monthlyMaint(["Generator service check", "Check fire extinguisher tag"]),
    ],
  },
  {
    id: "kitchen",
    name: "Commercial kitchen",
    blurb: "Catering, ghost kitchen, commissary",
    units: [
      { name: "Walk-in cooler", kind: "fridge", checkTimes: AM_PM },
      { name: "Reach-in fridge", kind: "fridge", checkTimes: AM_PM },
      { name: "Walk-in freezer", kind: "freezer", checkTimes: ["09:00"] },
      { name: "Blast chiller", kind: "other", checkTimes: ["09:00"] },
    ],
    lists: [
      opening(["Dish machine at temperature and sanitizer level checked", "Receiving area clean"]),
      closing(["All equipment cleaned and sanitized", "Floor drains cleaned"]),
      weeklyClean(["Clean walk-in shelving", "Delime dish machine", "Clean hood filters"]),
      monthlyMaint(["Clean ice machine", "Calibrate all probe thermometers"]),
    ],
  },
];

export function getTemplate(id: string): Template {
  return TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
}
