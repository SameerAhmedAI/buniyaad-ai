// BKT inference on the device. Mirrors model/bkt.py (fitting stays in Python).

export const DEFAULT_PARAMS = { p_init: 0.4, p_learn: 0.15, p_slip: 0.1, p_guess: 0.15 };

export function getParams(params, sid) {
  return (params && params[sid]) || DEFAULT_PARAMS;
}

export function updatePosterior(pMastered, correct, pSlip, pGuess) {
  let num, den;
  if (correct) {
    num = pMastered * (1 - pSlip);
    den = num + (1 - pMastered) * pGuess;
  } else {
    num = pMastered * pSlip;
    den = num + (1 - pMastered) * (1 - pGuess);
  }
  return den > 0 ? num / den : pMastered;
}

// Apply the between-sessions learning transition.
export function applyLearning(pMastered, pLearn) {
  return pMastered + (1 - pMastered) * pLearn;
}
