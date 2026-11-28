import mermaid from 'mermaid';
import { sysmlDiagram } from '../src/index.js';

const sample = `sysml-beta
    title Vehicle Assembly
    port def FuelCmd;
    port def Torque;

    part def Vehicle {
        attribute mass : Real = 1400;
        part engine : Engine[1];
        part wheels : Wheel[4];
        port fuelCmd : FuelCmd;
        port fuelReturn : ~FuelCmd;
    }

    part def Engine {
        attribute displacement : Real[1];
        port torque : Torque;
    }

    part def Wheel {
        port axle;
    }

    part def SportsCar :> Vehicle;

    connect fuelCmd to torque;
`;

const registered = new Set(mermaid.getRegisteredDiagramsMetadata?.().map((entry) => entry.id) ?? []);

async function renderSample(): Promise<void> {
  mermaid.initialize({ startOnLoad: false });
  if (!registered.has(sysmlDiagram.id)) {
    await mermaid.registerExternalDiagrams([sysmlDiagram]);
    registered.add(sysmlDiagram.id);
  }
  const { svg } = await mermaid.render('sysml-sandbox', sample);
  const host = document.querySelector('#diagram');
  if (host) {
    host.innerHTML = svg;
  }
  const status = document.querySelector('#status');
  if (status) {
    status.textContent = '';
  }
}

renderSample().catch((error: unknown) => {
  const status = document.querySelector('#status');
  const message = error instanceof Error ? error.message : String(error);
  if (status) {
    status.textContent = message;
  }
  console.error(error);
});
