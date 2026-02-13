
import { validateProject } from './src/validation.js';

const project = {
  id: 'diamond',
  name: 'Diamond Graph',
  createdAt: '',
  updatedAt: '',
  nodes: [
    { id: 'source', type: 'source', label: 'Source', position: { lat: 0, lng: 0 }, params: {}, ports: { inputs: 0, outputs: 2 } },
    { id: 'A', type: 'hose', label: 'Hose A', position: { lat: 0, lng: 0 }, params: {}, ports: { inputs: 1, outputs: 1 } },
    { id: 'B', type: 'hose', label: 'Hose B', position: { lat: 0, lng: 0 }, params: {}, ports: { inputs: 1, outputs: 1 } },
    { id: 'C', type: 'appliance', label: 'Wye C', position: { lat: 0, lng: 0 }, params: {}, ports: { inputs: 2, outputs: 1 } },
    { id: 'D', type: 'nozzle', label: 'Nozzle D', position: { lat: 0, lng: 0 }, params: { pressure: 3 }, ports: { inputs: 1, outputs: 0 } }
  ],
  edges: [
    { id: 'e1', from: 'source', to: 'A', lengthMeters: 100, diameterMm: 75, targetFlowLpm: 500, geometry: [] }, // Path A (long)
    { id: 'e2', from: 'source', to: 'B', lengthMeters: 10, diameterMm: 75, targetFlowLpm: 500, geometry: [] }, // Path B (short)
    { id: 'e3', from: 'A', to: 'C', lengthMeters: 10, diameterMm: 75, targetFlowLpm: 500, geometry: [] },
    { id: 'e4', from: 'B', to: 'C', lengthMeters: 100, diameterMm: 75, targetFlowLpm: 500, geometry: [] },
    { id: 'e5', from: 'C', to: 'D', lengthMeters: 10, diameterMm: 75, targetFlowLpm: 500, geometry: [] }
  ]
};

// Path A: 100 + 10 = 110m
// Path B: 10 + 100 = 110m
// Both same length. Pressure at C should be same.

// Make Path B shorter:
project.edges[3].lengthMeters = 10;
// Path B total: 20m.

const vehicle = {
  pumpCurve: [{ flowLpm: 0, pressureBar: 10 }, { flowLpm: 2000, pressureBar: 10 }] // Constant 10 bar
};

console.log('Running validation with BFS...');
const result = validateProject(project, vehicle);

const pD = result.pressureAtNozzles['D'];
console.log(`Pressure at D: ${pD}`);

// Expected:
// Path A loss (110m) -> 1.1 * 0.125 = 0.1375. P_C_A = 9.8625.
// Path B loss (20m) -> 0.2 * 0.125 = 0.025. P_C_B = 9.975.
// Max P_C = 9.975.
// Loss C->D (10m) -> 0.1 * 0.125 = 0.0125.
// Expected P_D = 9.975 - 0.0125 = 9.9625.

const expected = 9.9625;
if (Math.abs(pD - expected) < 0.000001) {
  console.log('Test Passed: Pressure at D matches expected value from shorter path.');
} else {
  console.error(`Test Failed: Expected ${expected}, got ${pD}`);
  process.exit(1);
}
