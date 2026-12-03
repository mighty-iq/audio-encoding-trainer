// Helpers for the item-generator tests (m2-items; not a test file itself).
// The 1.0 solver's checks that 1.1 retires on purpose: A1 level roving in Crowd (one other voice louder or quieter
// at random; more voices spread ±4 dB), A1's fresh noise mix in Far (several beds whose powers add up to the dial)
// and B5's combined top steps in Strange (object values). tests/sim/solver.mjs (m1-engine) learns the 1.1 rules
// (docs/dev/requests.md, 2026-12-03 15:35); once it has, none of these messages appear and the filter is a no-op.
// engine-items-m2.test.mjs checks the 1.1 rules themselves.
export function retired(ES, spec, msg) {
  if (spec.ex === 'crowd' && /masker level .* does not match tmr|one other voice above the target/.test(msg)) return true;
  if (spec.ex === 'far' && /noise level mismatch/.test(msg) && (spec.audio.beds || []).length > 1) return true;
  if (spec.ex === 'strange' && /family (fast|muffled|vocoded) fx mismatch/.test(msg)) {
    const f = Object.keys(spec.setting.dials)[0], d = ES.engine.dialDef('strange', f);
    return !!d && typeof d.values[spec.setting.dials[f]] === 'object';
  }
  return false;
}
export function solverErrors(ES, X, checkSpec, spec) { return checkSpec(ES, X, spec).filter((m) => !retired(ES, spec, m)); }
