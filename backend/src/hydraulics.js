export const diameterLossLookup = {
  38: 0.9,
  45: 0.6,
  65: 0.3,
  75: 0.25,
  100: 0.12
};

export function interpolatePumpPressure(curve, flow) {
  if (!curve?.length) return 0;
  const sorted = [...curve].sort((a, b) => a.flowLpm - b.flowLpm);
  if (flow <= sorted[0].flowLpm) return sorted[0].pressureBar;
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (flow >= a.flowLpm && flow <= b.flowLpm) {
      const t = (flow - a.flowLpm) / (b.flowLpm - a.flowLpm);
      return a.pressureBar + t * (b.pressureBar - a.pressureBar);
    }
  }
  return sorted[sorted.length - 1].pressureBar;
}

export function hoseLossPer100m(diameterMm, flowLpm) {
  const factor = diameterLossLookup[diameterMm] ?? 0.5;
  return factor * (flowLpm / 1000);
}
