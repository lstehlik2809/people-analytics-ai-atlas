// Equal-tailed credible intervals for a binomial probability, evaluated locally.
// Shift small arguments up before using the Stirling series (DLMF 5.11.1).
function logGamma(x) {
  let shift = 0;
  while (x < 10) {
    shift -= Math.log(x);
    x += 1;
  }
  const t = 1 / (x * x);
  const correction = (1/12 + t * (-1/360 + t * (1/1260 + t * (-1/1680 + t/1188)))) / x;
  return shift + (x - 0.5) * Math.log(x) - x + 0.5 * Math.log(2 * Math.PI) + correction;
}

// Regularized incomplete beta via the continued fraction in DLMF 8.17.22.
// Evaluate the faster-converging side and reflect the other tail by symmetry.
function betaCDF(x, a, b, logBeta) {
  const reflect = x > (a + 1) / (a + b + 2);
  const factor = Math.exp(a * Math.log(x) + b * Math.log1p(-x) - logBeta);
  if (reflect) {
    [a, b] = [b, a];
    x = 1 - x;
  }
  // Modified Lentz iteration for the denominator 1 + d1/(1 + d2/(1 + ...)).
  let c = 1, d = 0, fraction = 1;
  for (let m = 0; m < 4096; m++) {
    const k = a + 2 * m;
    const odd = -(a + m) * (a + b + m) * x / (k * (k + 1));
    const even = (m + 1) * (b - m - 1) * x / ((k + 1) * (k + 2));
    const previous = fraction;
    for (const coefficient of [odd, even]) {
      c = (1 + coefficient / c) || 1e-300;
      d = 1 / ((1 + coefficient * d) || 1e-300);
      fraction *= c * d;
    }
    if (Math.abs(fraction - previous) <= 1e-14 * Math.abs(fraction)) {
      const tail = factor / (a * fraction);
      return reflect ? 1 - tail : tail;
    }
  }
  throw new RangeError('Incomplete beta did not converge');
}

function lowerQuantile(a, b, logBeta) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 64; i++) {
    const mid = (lo + hi) / 2;
    if (mid === lo || mid === hi) break;
    if (betaCDF(mid, a, b, logBeta) < 0.025) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export function jeffreysInterval(yes, n) {
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(yes) || n < 1 || yes < 0 || yes > n) {
    throw new RangeError('Expected 0 ≤ Yes ≤ total with a positive integer total');
  }
  const a = yes + 0.5;
  const b = (n - yes) + 0.5;
  const logBeta = logGamma(a) + logGamma(b) - logGamma(a + b);
  return [lowerQuantile(a, b, logBeta), 1 - lowerQuantile(b, a, logBeta)];
}
