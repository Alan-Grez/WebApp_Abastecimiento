import { projectSchema, edgeSchema, nodeSchema } from './schemas.js';
import { diameterLossLookup, interpolatePumpPressure, hoseLossPer100m } from './hydraulics.js';

export function validateProject(project, vehicle) {
  const validation = { warnings: [], errors: [], pressureAtNozzles: {} };
  const proj = projectSchema.safeParse(project);
  if (!proj.success) {
    validation.errors.push('Proyecto inválido');
    return validation;
  }
  const vehicleMaxFlow = vehicle?.discharges?.reduce((sum, d) => sum + d.maxFlowLpm, 0) || 0;
  const nodes = proj.data.nodes;
  const edges = proj.data.edges;

  const edgesByTarget = edges.reduce((acc, e) => {
    acc[e.to] = acc[e.to] || [];
    acc[e.to].push(e);
    return acc;
  }, {});
  const edgesBySource = edges.reduce((acc, e) => {
    acc[e.from] = acc[e.from] || [];
    acc[e.from].push(e);
    return acc;
  }, {});

  nodes.forEach((node) => {
    const inflow = (edgesByTarget[node.id] || []).reduce((sum, e) => sum + e.targetFlowLpm, 0);
    const outflow = (edgesBySource[node.id] || []).reduce((sum, e) => sum + e.targetFlowLpm, 0);
    if (node.type === 'source') {
      if (vehicleMaxFlow && outflow > vehicleMaxFlow) {
        validation.errors.push(`Fuera de capacidad de la fuente (${outflow} LPM > ${vehicleMaxFlow} LPM)`);
      }
    } else if (outflow > inflow) {
      validation.errors.push(`Sale más agua de la que entra en ${node.label}`);
    }
  });

  const pressureAtNode = new Map();
  const sourceNode = nodes.find((n) => n.type === 'source');
  if (sourceNode) {
    const totalFlow = (edgesBySource[sourceNode.id] || []).reduce((sum, e) => sum + e.targetFlowLpm, 0);
    const sourcePressure = interpolatePumpPressure(vehicle?.pumpCurve, totalFlow) || 8;
    pressureAtNode.set(sourceNode.id, sourcePressure);
  }

  const queue = [];
  if (sourceNode) {
    queue.push(sourceNode.id);
  }

  // BFS to propagate pressure
  while (queue.length > 0) {
    const nodeId = queue.shift();
    const outgoing = edgesBySource[nodeId] || [];

    for (const edge of outgoing) {
      const currentPressure = pressureAtNode.get(nodeId) ?? 0;
      const drop = (edge.lengthMeters / 100) * hoseLossPer100m(edge.diameterMm, edge.targetFlowLpm);
      const targetPressure = Math.max(currentPressure - drop, 0);

      const existingPressure = pressureAtNode.get(edge.to) ?? -1;

      // Update if we found a path with higher pressure (or first time visiting)
      if (targetPressure > existingPressure) {
        pressureAtNode.set(edge.to, targetPressure);
        // Add to queue to propagate this new higher pressure to downstream nodes
        queue.push(edge.to);
      }
    }
  }

  nodes.filter((n) => n.type === 'nozzle').forEach((nozzle) => {
    const pIn = pressureAtNode.get(nozzle.id) ?? 0;
    const required = nozzle.params.pressure ?? 3.5;
    if (pIn < required) {
      validation.errors.push(`Presión insuficiente en boquilla ${nozzle.label}: ${pIn.toFixed(1)} bar < ${required} bar`);
    }
    validation.pressureAtNozzles[nozzle.id] = pIn;
  });

  edges.forEach((edge) => {
    const factor = diameterLossLookup[edge.diameterMm];
    if (!factor) {
      validation.warnings.push(`Diámetro ${edge.diameterMm} mm sin coeficiente calibrado`);
    }
  });

  return validation;
}
