/**
 * Impact formulas, in ONE place (the web app shows what the server computes).
 *
 * - One meal (one serving) ≈ 0.4 kg of food. The team's working figure; the
 *   report should cite its source (WRAP's meal-weight figure is to be
 *   confirmed against WRAP's own publication before quoting it).
 * - CO₂ avoided ≈ 2.5 kg CO₂e per kg of food saved: FAO, "Food Wastage
 *   Footprint: Impacts on Natural Resources" (2013) estimates 3.3 Gt CO₂e for
 *   1.3 Gt of food lost or wasted a year, i.e. about 2.5 kg CO₂e per kg.
 *
 * Saved food is counted only for pickups that actually happened (collected,
 * confirmed by the handover code), never for listings.
 */
export const KG_PER_MEAL = 0.4;
export const CO2_KG_PER_KG_FOOD = 2.5;
/** One piece (a samosa, a roti, a pastry): a rough working figure, not a sourced one. */
export const KG_PER_PIECE = 0.1;

/** Kilograms for a number of servings, to the gram. */
export const kgForServings = (servings: number) => Math.round(servings * KG_PER_MEAL * 1000) / 1000;
