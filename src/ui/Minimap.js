/**
 * Live top-down city radar canvas showing Auraiya roads, Subhash Chowk,
 * buildings, interactive points, drivable car icon, and player heading.
 */
export class Minimap {
  constructor(canvas, mapData) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.mapData = mapData;
    this.viewRadius = 72; // meters visible while walking (zooms out slightly when driving)
  }

  render(focusPos, headingYaw, cameraYaw, vehicle = null, isDriving = false) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const targetRadius = isDriving ? 94 : 72;
    this.viewRadius += (targetRadius - this.viewRadius) * 0.14;
    const scale = (Math.min(w, h) * 0.5) / this.viewRadius;

    ctx.clearRect(0, 0, w, h);

    // Background terrain
    ctx.fillStyle = '#182026';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(cx, cy);

    const toX = (wx) => (wx - focusPos.x) * scale;
    const toY = (wz) => (wz - focusPos.z) * scale;

    // Roads
    ctx.fillStyle = '#333d47';
    for (const r of this.mapData.roads) {
      ctx.fillRect(
        toX(r.x - r.w * 0.5),
        toY(r.z - r.d * 0.5),
        r.w * scale,
        r.d * scale
      );
    }

    // Subhash Chowk roundabout
    const rb = this.mapData.roundabout;
    ctx.fillStyle = '#3c4854';
    ctx.beginPath();
    ctx.arc(toX(rb.x), toY(rb.z), rb.outerRadius * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c5534';
    ctx.beginPath();
    ctx.arc(toX(rb.x), toY(rb.z), rb.innerRadius * scale, 0, Math.PI * 2);
    ctx.fill();

    // Buildings
    ctx.fillStyle = '#4e5a66';
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    for (const b of this.mapData.buildings) {
      const bx = toX(b.x - b.w * 0.5);
      const by = toY(b.z - b.d * 0.5);
      ctx.fillRect(bx, by, b.w * scale, b.d * scale);
      ctx.strokeRect(bx, by, b.w * scale, b.d * scale);
    }

    // NH-19 center accent line
    ctx.strokeStyle = 'rgba(245,158,11,0.65)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(toX(-this.mapData.bounds), toY(0));
    ctx.lineTo(toX(this.mapData.bounds), toY(0));
    ctx.stroke();
    ctx.setLineDash([]);

    // Interactables
    for (const item of this.mapData.interactables) {
      ctx.fillStyle = item.color;
      ctx.beginPath();
      ctx.arc(toX(item.x), toY(item.z), 4.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0d1117';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Parked car icon when walking
    if (vehicle && !isDriving) {
      ctx.save();
      ctx.translate(toX(vehicle.position.x), toY(vehicle.position.z));
      ctx.rotate(-vehicle.heading + Math.PI);
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.fillRect(-3.5, -6, 7, 12);
      ctx.strokeRect(-3.5, -6, 7, 12);
      ctx.restore();
    }

    // Camera FOV wedge (subtle)
    ctx.save();
    ctx.rotate(-cameraYaw);
    ctx.fillStyle = 'rgba(245,158,11,0.14)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 26, -Math.PI * 0.5 - 0.42, -Math.PI * 0.5 + 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Active player or car chevron
    ctx.save();
    ctx.rotate(-headingYaw + Math.PI);
    ctx.fillStyle = isDriving ? '#ef4444' : '#fbbf24';
    ctx.strokeStyle = isDriving ? '#ffffff' : '#0b0f14';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, isDriving ? -9 : -8);
    ctx.lineTo(isDriving ? 6.2 : 5.5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(isDriving ? -6.2 : -5.5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // North badge
    ctx.fillStyle = 'rgba(13,17,23,0.85)';
    ctx.fillRect(cx - 10, 4, 20, 14);
    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 10px "Rajdhani", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', cx, 11.5);
  }
}
