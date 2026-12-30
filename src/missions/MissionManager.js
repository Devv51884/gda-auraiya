import * as THREE from 'three';
import { WORLD_BOUNDS } from '../config/constants.js';

/**
 * Interactive fictional NPCs, simple dialogue system, and safe passenger
 * transport missions across real OpenStreetMap Auraiya locations.
 */
export class MissionManager {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'auraiya_mission_npcs';
    this.scene.add(this.root);

    this.activeMission = null;
    this.completedCount = 0;
    this.pulseTimer = 0;

    this.npcs = [
      {
        id: 'sunita_passenger',
        name: 'Sunita',
        role: 'Commuter • Subhash Chowk',
        x: 11.8,
        y: WORLD_BOUNDS.sidewalkHeight,
        z: 18.2,
        yaw: -0.6,
        radius: 3.6,
        color: '#0ea5e9',
        topColor: '#be123c',
        dialogue: 'Namaste! I need a safe ride to District Hospital Auraiya along the town road. Can you drop me off?',
        mission: {
          id: 'ride_hospital',
          title: 'Hospital Drop-Off',
          passenger: 'Sunita',
          destName: 'District Hospital Auraiya',
          destX: -446,
          destZ: 391,
          reward: 350,
        },
      },
      {
        id: 'vikram_vendor',
        name: 'Vikram',
        role: 'Market Vendor • NE Block',
        x: 20.5,
        y: WORLD_BOUNDS.sidewalkHeight,
        z: -13.0,
        yaw: 0.2,
        radius: 3.6,
        color: '#f59e0b',
        topColor: '#ea580c',
        dialogue: 'Subhash Chowk market is busy today! Need a quick lift to Arya Physiotherapy Clinic across South Link?',
        mission: {
          id: 'ride_arya',
          title: 'Clinic Express Ride',
          passenger: 'Vikram',
          destName: 'Arya Physiotherapy Clinic',
          destX: 168,
          destZ: 268,
          reward: 280,
        },
      },
      {
        id: 'dr_mehta',
        name: 'Dr. Mehta',
        role: 'Desk • District Hospital (OSM)',
        x: -449.0,
        y: 0.04,
        z: 388.0,
        yaw: 0.9,
        radius: 4.0,
        color: '#14b8a6',
        topColor: '#f8fafc',
        dialogue: 'Welcome to District Hospital Auraiya! Could you drive our duty nurse back to Subhash Chowk Hub?',
        mission: {
          id: 'ride_chowk',
          title: 'Return to Subhash Chowk',
          passenger: 'Hospital Staff',
          destName: 'Subhash Chowk Hub',
          destX: 14,
          destZ: 22,
          reward: 400,
        },
      },
      {
        id: 'ramesh_chai',
        name: 'Ramesh',
        role: 'Chai Wallah • Chai Point',
        x: 15.2,
        y: WORLD_BOUNDS.sidewalkHeight,
        z: 16.5,
        yaw: -0.9,
        radius: 3.2,
        color: '#10b981',
        topColor: '#0f766e',
        dialogue: 'Garama-garam kullad chai! Watch the Subhash Chowk signal — autos and buses stop on red. Press MAP anytime to check real Auraiya roads!',
        mission: null,
      },
    ];

    this._buildNpcMeshes();
    this._buildDropoffBeacon();
  }

  _buildNpcMeshes() {
    const box = new THREE.BoxGeometry(1, 1, 1);
    const skinMat = new THREE.MeshStandardMaterial({ color: '#c48d63', roughness: 0.85 });
    const hairMat = new THREE.MeshStandardMaterial({ color: '#1b1815', roughness: 0.9 });
    const legMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.9 });

    for (const n of this.npcs) {
      const g = new THREE.Group();
      g.position.set(n.x, n.y, n.z);
      g.rotation.y = n.yaw;

      const legs = new THREE.Mesh(box, legMat);
      legs.position.y = 0.38;
      legs.scale.set(0.36, 0.76, 0.22);
      const top = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ color: n.topColor, roughness: 0.8 }));
      top.position.y = 1.06;
      top.scale.set(0.46, 0.62, 0.26);
      const head = new THREE.Mesh(box, skinMat);
      head.position.y = 1.54;
      head.scale.set(0.28, 0.28, 0.28);
      const hair = new THREE.Mesh(box, hairMat);
      hair.position.set(0, 1.66, -0.02);
      hair.scale.set(0.29, 0.1, 0.29);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.75, 1.0, 20),
        new THREE.MeshBasicMaterial({ color: n.color, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;

      const marker = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        new THREE.MeshBasicMaterial({ color: n.color })
      );
      marker.position.y = 2.15;

      g.add(legs, top, head, hair, ring, marker);
      this.root.add(g);
      n.group = g;
      n.ring = ring;
      n.marker = marker;
    }
  }

  _buildDropoffBeacon() {
    this.dropoffGroup = new THREE.Group();
    this.dropoffGroup.visible = false;

    this.dropoffRing = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.3, 28),
      new THREE.MeshBasicMaterial({ color: '#14b8a6', side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
    );
    this.dropoffRing.rotation.x = -Math.PI / 2;
    this.dropoffRing.position.y = 0.14;

    this.dropoffBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.5, 24, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: '#14b8a6', transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false })
    );
    this.dropoffBeam.position.y = 12;

    this.dropoffGroup.add(this.dropoffRing, this.dropoffBeam);
    this.root.add(this.dropoffGroup);
  }

  findNearestNpc(pos) {
    let best = null;
    let bestD = Infinity;
    for (const n of this.npcs) {
      const d = Math.hypot(pos.x - n.x, pos.z - n.z);
      if (d <= n.radius && d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  acceptMission(mission) {
    if (!mission) return false;
    this.activeMission = { ...mission };
    this.dropoffGroup.position.set(mission.destX, 0, mission.destZ);
    this.dropoffGroup.visible = true;
    return true;
  }

  cancelMission() {
    this.activeMission = null;
    this.dropoffGroup.visible = false;
  }

  getActiveMission() {
    return this.activeMission;
  }

  getNpcMapMarkers() {
    return this.npcs.map((n) => ({
      x: n.x,
      z: n.z,
      color: n.color,
      hasMission: Boolean(n.mission),
    }));
  }

  update(dt, focusPos) {
    this.pulseTimer += dt;
    const pulse = 0.92 + Math.sin(this.pulseTimer * 4.2) * 0.12;
    for (const n of this.npcs) {
      n.ring.scale.set(pulse, pulse, 1);
      n.marker.rotation.y += dt * 1.9;
      n.marker.position.y = 2.15 + Math.sin(this.pulseTimer * 3.0 + n.x) * 0.12;
    }

    if (this.activeMission) {
      this.dropoffRing.scale.set(pulse, pulse, 1);
      const dist = Math.hypot(focusPos.x - this.activeMission.destX, focusPos.z - this.activeMission.destZ);
      if (dist <= 11.0) {
        const finished = this.activeMission;
        this.activeMission = null;
        this.dropoffGroup.visible = false;
        this.completedCount += 1;
        return { completed: finished, distance: 0 };
      }
      return { completed: null, distance: dist };
    }
    return { completed: null, distance: null };
  }
}
