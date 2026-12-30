/**
 * Live top-down city radar canvas showing the Subhash Chowk starter hub AND
 * real OpenStreetMap Auraiya city roads, building footprints, hospitals,
 * petrol stations, bus stops, parking bays, mission markers, vehicle, and
 * player heading — with interactive zoom levels.
 */
const ZOOM_LEVELS = [58, 95, 165, 310, 620, 1180];

export class Minimap {
  constructor(canvas, mapData, cityExpansion = null) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.mapData = mapData;
    this.cityExpansion = cityExpansion;
    this.zoomIndex = 1; // Default ~95m radius (shows Subhash Chowk + link exits clearly)
    this.manualZoom = false;
    this.viewRadius = ZOOM_LEVELS[this.zoomIndex];
  }

  zoomIn() {
    this.manualZoom = true;
    this.zoomIndex = Math.max(0, this.zoomIndex - 1);
    return ZOOM_LEVELS[this.zoomIndex];
  }

  zoomOut() {
    this.manualZoom = true;
    this.zoomIndex = Math.min(ZOOM_LEVELS.length - 1, this.zoomIndex + 1);
    return ZOOM_LEVELS[this.zoomIndex];
  }

  getZoomLabel() {
    const r = ZOOM_LEVELS[this.zoomIndex];
    return r >= 1000 ? `${(r / 1000).toFixed(1)}km` : `${r}m`;
  }

  render(focusPos, headingYaw, cameraYaw, vehicle = null, isDriving = false, extra = null) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const targetRadius = this.manualZoom
      ? ZOOM_LEVELS[this.zoomIndex]
      : isDriving
        ? 118
        : 78;
    this.viewRadius += (targetRadius - this.viewRadius) * 0.16;
    const scale = (Math.min(w, h) * 0.5) / this.viewRadius;
    const maxVis = this.viewRadius * 1.45;

    ctx.clearRect(0, 0, w, h);

    // Background terrain
    ctx.fillStyle = '#151c22';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(cx, cy);

    const toX = (wx) => (wx - focusPos.x) * scale;
    const toY = (wz) => (wz - focusPos.z) * scale;

    // 1. Real OpenStreetMap expansion roads (from same dataset as 3D ChunkManager!)
    if (this.cityExpansion) {
      const osm = this.cityExpansion.getOsmData();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Connectors
      ctx.strokeStyle = '#3b4652';
      ctx.lineWidth = Math.max(2, 10 * scale);
      for (const c of osm.connectors) {
        ctx.beginPath();
        c.pts.forEach(([px, pz], i) => (i === 0 ? ctx.moveTo(toX(px), toY(pz)) : ctx.lineTo(toX(px), toY(pz))));
        ctx.stroke();
      }

      // OSM roads sorted by class for crisp hierarchy
      const drawRoadClass = (matchFn, color, minLw) => {
        ctx.strokeStyle = color;
        for (const r of osm.roads) {
          if (!matchFn(r)) continue;
          ctx.lineWidth = Math.max(minLw, r.w * scale);
          ctx.beginPath();
          r.pts.forEach(([px, pz], i) => (i === 0 ? ctx.moveTo(toX(px), toY(pz)) : ctx.lineTo(toX(px), toY(pz))));
          ctx.stroke();
        }
      };

      drawRoadClass((r) => r.cls === 'residential' || r.cls === 'service' || r.cls === 'unclassified', '#2f3a44', 1.2);
      drawRoadClass((r) => r.cls === 'tertiary' || r.cls === 'tertiary_link' || r.cls === 'motorway_link', '#465361', 1.8);
      drawRoadClass((r) => r.cls === 'primary', '#5b7896', 2.4); // SH-21 Dibiyapur Rd
      drawRoadClass((r) => r.cls === 'trunk', '#c27b26', 2.8); // Real NH-19 Highway

      // Real OSM building footprints
      ctx.fillStyle = '#6f8ea8';
      for (const ob of osm.osmBuildings) {
        if (Math.hypot(ob.cx - focusPos.x, ob.cz - focusPos.z) > maxVis) continue;
        ctx.beginPath();
        ob.pts.forEach(([px, pz], i) => (i === 0 ? ctx.moveTo(toX(px), toY(pz)) : ctx.lineTo(toX(px), toY(pz))));
        ctx.closePath();
        ctx.fill();
      }

      // Procedural placeholder buildings (only when zoomed in enough)
      if (this.viewRadius <= 340) {
        ctx.fillStyle = 'rgba(78, 90, 102, 0.72)';
        const pbs = this.cityExpansion.getPlaceholderBuildings();
        for (let i = 0; i < pbs.length; i++) {
          const b = pbs[i];
          if (Math.abs(b.x - focusPos.x) > maxVis || Math.abs(b.z - focusPos.z) > maxVis) continue;
          const bw = Math.max(2, b.w * scale);
          const bd = Math.max(2, b.d * scale);
          ctx.fillRect(toX(b.x) - bw * 0.5, toY(b.z) - bd * 0.5, bw, bd);
        }
      }
    }

    // 2. Starter Subhash Chowk Hub roads & buildings
    ctx.fillStyle = '#333d47';
    for (const r of this.mapData.roads) {
      if (Math.abs(r.x - focusPos.x) > maxVis + r.w && Math.abs(r.z - focusPos.z) > maxVis + r.d) continue;
      ctx.fillRect(toX(r.x - r.w * 0.5), toY(r.z - r.d * 0.5), r.w * scale, r.d * scale);
    }

    const rb = this.mapData.roundabout;
    ctx.fillStyle = '#3c4854';
    ctx.beginPath();
    ctx.arc(toX(rb.x), toY(rb.z), Math.max(2.5, rb.outerRadius * scale), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c5534';
    ctx.beginPath();
    ctx.arc(toX(rb.x), toY(rb.z), Math.max(1.2, rb.innerRadius * scale), 0, Math.PI * 2);
    ctx.fill();

    if (this.viewRadius <= 340) {
      ctx.fillStyle = '#4e5a66';
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 0.8;
      for (const b of this.mapData.buildings) {
        const bx = toX(b.x - b.w * 0.5);
        const by = toY(b.z - b.d * 0.5);
        ctx.fillRect(bx, by, b.w * scale, b.d * scale);
        ctx.strokeRect(bx, by, b.w * scale, b.d * scale);
      }
    }

    // Hub NH-19 center accent line
    ctx.strokeStyle = 'rgba(245,158,11,0.65)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(toX(-this.mapData.bounds), toY(0));
    ctx.lineTo(toX(this.mapData.bounds), toY(0));
    ctx.stroke();
    ctx.setLineDash([]);

    // 3. Starter Interactables
    for (const item of this.mapData.interactables) {
      ctx.fillStyle = item.color;
      ctx.beginPath();
      ctx.arc(toX(item.x), toY(item.z), 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0d1117';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // 4. Expanded City POIs (Hospitals, Fuel, Bus Stops, Parking)
    if (this.cityExpansion) {
      const pois = this.cityExpansion.getCityPois();
      for (const p of pois) {
        const sx = toX(p.x);
        const sy = toY(p.z);
        if (Math.abs(sx) > cx + 8 || Math.abs(sy) > cy + 8) continue;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(sx, sy, p.verified ? 4.4 : 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0d1117';
        ctx.lineWidth = 1.1;
        ctx.stroke();

        if (p.verified || this.viewRadius <= 350) {
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 7px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const glyph = p.type === 'hospital' ? 'H' : p.type === 'fuel' ? 'F' : p.type === 'bus' ? 'B' : 'P';
          ctx.fillText(glyph, sx, sy + 0.3);
        }
      }
    }

    // 4b. Live AI Traffic dots
    if (extra && extra.trafficVehicles) {
      for (const tv of extra.trafficVehicles) {
        const sx = toX(tv.x);
        const sy = toY(tv.z);
        if (Math.abs(sx) > cx + 6 || Math.abs(sy) > cy + 6) continue;
        ctx.fillStyle = tv.type === 'auto' ? '#facc15' : tv.type === 'bus' ? '#60a5fa' : tv.type === 'bike' ? '#f97316' : '#cbd5e1';
        ctx.beginPath();
        ctx.arc(sx, sy, tv.type === 'bus' ? 2.8 : 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4c. Interactive Mission NPCs (diamonds) & active drop-off beacon (clamped to radar edge!)
    if (extra && extra.missionNpcs) {
      for (const n of extra.missionNpcs) {
        const sx = toX(n.x);
        const sy = toY(n.z);
        if (Math.abs(sx) > cx + 6 || Math.abs(sy) > cy + 6) continue;
        ctx.fillStyle = n.color;
        ctx.strokeStyle = '#0d1117';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(sx, sy, n.hasMission ? 3.8 : 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    if (extra && extra.activeMission) {
      const m = extra.activeMission;
      let sx = toX(m.destX);
      let sy = toY(m.destZ);
      const maxEdge = Math.min(cx, cy) - 10;
      const d = Math.hypot(sx, sy);
      if (d > maxEdge) {
        sx = (sx / d) * maxEdge;
        sy = (sy / d) * maxEdge;
      }
      ctx.fillStyle = '#14b8a6';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sx, sy, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 5. Parked car icon when walking
    if (vehicle && !isDriving) {
      ctx.save();
      ctx.translate(toX(vehicle.position.x), toY(vehicle.position.z));
      ctx.rotate(-vehicle.heading + Math.PI);
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.3;
      ctx.fillRect(-3.2, -5.5, 6.4, 11);
      ctx.strokeRect(-3.2, -5.5, 6.4, 11);
      ctx.restore();
    }

    // 6. Subtle Camera FOV wedge
    ctx.save();
    ctx.rotate(-cameraYaw);
    ctx.fillStyle = 'rgba(245,158,11,0.14)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 22, -Math.PI * 0.5 - 0.42, -Math.PI * 0.5 + 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 7. Active player or car chevron
    ctx.save();
    ctx.rotate(-headingYaw + Math.PI);
    ctx.fillStyle = isDriving ? '#ef4444' : '#fbbf24';
    ctx.strokeStyle = isDriving ? '#ffffff' : '#0b0f14';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, isDriving ? -8.5 : -7.5);
    ctx.lineTo(isDriving ? 5.8 : 5.0, 5.5);
    ctx.lineTo(0, 2.8);
    ctx.lineTo(isDriving ? -5.8 : -5.0, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // North badge
    ctx.fillStyle = 'rgba(13,17,23,0.88)';
    ctx.fillRect(cx - 10, 4, 20, 14);
    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', cx, 11.5);

    // Zoom scale pill (bottom-right inside canvas)
    const lbl = this.getZoomLabel();
    ctx.fillStyle = 'rgba(13,17,23,0.82)';
    ctx.fillRect(w - 38, h - 18, 34, 14);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(lbl, w - 21, h - 11);
  }
}
