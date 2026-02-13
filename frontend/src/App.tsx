import React, { useEffect, useMemo, useState } from 'react';
import ReactFlow, { Background, Controls, MiniMap, useEdgesState, useNodesState, Node } from 'reactflow';
import 'reactflow/dist/style.css';
import { MapCanvas } from './components/MapCanvas';
import { ErrorConsole } from './components/ErrorConsole';
import { IconNode } from './components/IconNode';
import { catalogGroupedByOrder, buildNodeFromCatalog, CatalogGroupId, iconForVariant } from './lib/catalog';
import { ArmadaProject, VehicleSpec } from './types';
import { validateProject } from './lib/validation';
import { subscribeToErrors, trackError, TrackedError } from './lib/errorTracking';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

const paletteOrder: CatalogGroupId[] = ['fuentes_de_agua', 'mangueras', 'pitones', 'accesorios'];
const orderedCatalog = catalogGroupedByOrder(paletteOrder);

const initialSource = buildNodeFromCatalog(
  orderedCatalog[0].items.find((i) => i.variant === 'carro')!,
  -33.4489,
  -70.6693
);
initialSource.id = 'source-1';

const initialNozzle = buildNodeFromCatalog(
  orderedCatalog[2].items.find((i) => i.variant === 'piton')!,
  -33.4495,
  -70.6691
);
initialNozzle.id = 'nozzle-1';
initialNozzle.params = { ...initialNozzle.params, flowTargetLpm: 500, pressure: 3.5 };

const initialProject: ArmadaProject = {
  id: 'demo-1',
  name: 'Armada demo',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  vehicleId: 'pumper-1500',
  nodes: [initialSource, initialNozzle],
  edges: [
    {
      id: 'edge-1',
      from: 'source-1',
      to: 'nozzle-1',
      geometry: [
        { lat: -33.4489, lng: -70.6693 },
        { lat: -33.4495, lng: -70.6691 },
      ],
      lengthMeters: 80,
      diameterMm: 45,
      targetFlowLpm: 500,
    },
  ],
};

const mapCenter: [number, number] = [initialProject.nodes[0].position.lng, initialProject.nodes[0].position.lat];

function latLngToXY(center: [number, number], lat: number, lng: number) {
  const dx = (lng - center[0]) * 100000;
  const dy = (lat - center[1]) * -100000;
  return { x: dx + 400, y: dy + 300 };
}

function xyToLatLng(center: [number, number], x: number, y: number) {
  const dx = x - 400;
  const dy = y - 300;
  const lng = dx / 100000 + center[0];
  const lat = dy / -100000 + center[1];
  return { lat, lng };
}

function App() {
  const [project, setProject] = useState<ArmadaProject>(initialProject);
  const [validation, setValidation] = useState(() => validateProject(initialProject));
  const [vehicles, setVehicles] = useState<VehicleSpec[]>([]);
  const [selectedVehicle, setSelectedVehicle] = useState<VehicleSpec | undefined>();
  const [errors, setErrors] = useState<TrackedError[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const paletteGroups = useMemo(() => orderedCatalog, []);

  useEffect(() => {
    const unsubscribe = subscribeToErrors(setErrors);
    return unsubscribe;
  }, []);

  useEffect(() => {
    fetch(`${API_URL}/api/vehicles`)
      .then((r) => r.json())
      .then((data) => {
        setVehicles(data);
        const v = data.find((d: VehicleSpec) => d.id === project.vehicleId) || data[0];
        setSelectedVehicle(v);
      })
      .catch((err) => {
        trackError(err, { action: 'fetch-vehicles' });
        setVehicles([]);
      });
  }, [project.vehicleId]);

  useEffect(() => {
    setValidation(validateProject(project, selectedVehicle));
  }, [project, selectedVehicle]);

  const flowNodes = useMemo(
    () =>
      project.nodes.map((n) => ({
        id: n.id,
        data: { label: n.label, icon: iconForVariant(n.variant), alt: n.label },
        position: latLngToXY(mapCenter, n.position.lat, n.position.lng),
        type: 'iconNode',
      })),
    [project.nodes]
  );

  const flowEdges = useMemo(
    () =>
      project.edges.map((e) => ({
        id: e.id,
        source: e.from,
        target: e.to,
        label: `${e.targetFlowLpm} LPM / ${e.diameterMm}mm`,
        animated: true,
      })),
    [project.edges]
  );

  const [nodes, setNodes, onNodesChange] = useNodesState(flowNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(flowEdges);

  useEffect(() => {
    setNodes(flowNodes);
  }, [flowNodes, setNodes]);

  useEffect(() => {
    setEdges(flowEdges);
  }, [flowEdges, setEdges]);

  const addComponent = (itemId: string) => {
    const group = paletteGroups.flatMap((g) => g.items).find((c) => c.id === itemId);
    if (!group) return;
    const newNode = buildNodeFromCatalog(
      group,
      initialProject.nodes[0].position.lat + 0.0003,
      initialProject.nodes[0].position.lng
    );
    setProject((prev) => ({ ...prev, nodes: [...prev.nodes, newNode], updatedAt: new Date().toISOString() }));
  };

  const nodeTypes = useMemo(() => ({ iconNode: IconNode }), []);

  const onNodeDragStop = (_event: React.MouseEvent, node: Node) => {
    const { lat, lng } = xyToLatLng(mapCenter, node.position.x, node.position.y);
    setProject((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      nodes: prev.nodes.map((n) =>
        n.id === node.id ? { ...n, position: { lat, lng } } : n
      ),
    }));
  };

  const saveProject = async () => {
    try {
      const response = await fetch(`${API_URL}/api/plans`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(project),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        const err = new Error(payload.error || 'No se pudo guardar el proyecto');
        trackError(err, { action: 'save-project', status: response.status, requestId: payload.requestId });
        alert(`Error al guardar: ${err.message}` + (payload.requestId ? ` (ID ${payload.requestId})` : ''));
        return;
      }
      alert('Proyecto guardado en backend (archivo JSON).');
    } catch (error) {
      const tracked = trackError(error, { action: 'save-project' });
      alert(`No se pudo guardar. Revisa la consola de errores (${tracked.id}).`);
    }
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <h2>Catálogo</h2>
        <div className="palette-grid">
          {paletteGroups.map((group) => (
            <div key={group.id} className="palette-group">
              <h4>{group.id.replace(/_/g, ' ')}</h4>
              <div className="palette-items">
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    className="palette-item"
                    aria-label={item.label}
                    title={item.label}
                    onClick={() => addComponent(item.id)}
                  >
                    <img src={item.icon} alt="" />
                    <span className="sr-only">{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <h3>Carro bomba</h3>
        <select
          value={project.vehicleId}
          onChange={(e) => {
            const v = vehicles.find((veh) => veh.id === e.target.value);
            setSelectedVehicle(v);
            setProject((prev) => ({ ...prev, vehicleId: e.target.value }));
          }}
        >
          <option value="">-- selecciona --</option>
          {vehicles.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </select>

        {selectedVehicle && (
          <div className="validation-panel">
            <strong>{selectedVehicle.name}</strong>
            <div>Tanque: {selectedVehicle.tankLiters} L</div>
            <div>Modos: {selectedVehicle.modes.join(', ')}</div>
          </div>
        )}

        <div className="validation-panel">
          <h4>Validación</h4>
          {validation.errors.length === 0 && validation.warnings.length === 0 && (
            <div className="validation-ok">Sin observaciones</div>
          )}
          {validation.errors.length > 0 && (
            <ul className="validation-error">
              {validation.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          {validation.warnings.length > 0 && (
            <ul className="validation-warning">
              {validation.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          <button onClick={saveProject}>Guardar armada</button>
        </div>
        <ErrorConsole errors={errors} />
      </aside>
      {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} aria-hidden />}
      <main className="map-canvas">
        <button
          className="sidebar-toggle"
          onClick={() => setSidebarOpen((open) => !open)}
          aria-expanded={sidebarOpen}
        >
          {sidebarOpen ? 'Ocultar panel' : 'Abrir panel'}
        </button>
        <MapCanvas center={mapCenter} />
        <div className="flow-overlay">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeDragStop={onNodeDragStop}
            nodeTypes={nodeTypes}
            fitView
          >
            <Background />
            <MiniMap />
            <Controls />
          </ReactFlow>
        </div>
      </main>
    </div>
  );
}

export default App;
