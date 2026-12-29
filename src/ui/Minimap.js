/**
 * Live top-down city radar canvas showing Auraiya roads, Subhash Chowk,
 * buildings, interactive points, and player heading.
 */
export class Minimap {
  constructor(canvas, mapData) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.mapData = mapData;
    this.viewRadius = 72; // meters visible from center to edge
  }

  render(playerPos, playerYaw, cameraYaw) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const scale = (Math.min(w, h) * 0.5) / this.viewRadius;

    ctx.clearRect(0, 0, w, h);

    // Background terrain
    ctx.fillStyle = '#182026';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    // Clip to rounded radar viewport
    ctx.translate(cx, cy);

    // Draw north-up map centered on player for crisp geographical readability
    const toX = (wx) => (wx - playerPos.x) * scale;
    const toY = (wz) => (wz - playerPos.z) * scale;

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
      ctx.arc(toX(item.x), toY(item.z), 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0d1117';
      ctx.lineWidth = 1.5;
      ctx.stroke();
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

    // Player chevron (pointing toward player facingYaw)
    // In Three.js: facing forward = (sin(yaw), cos(yaw)) in (X, Z)
    const dirAngle = Math.atan2(Math.sin(playerYaw), Math.cos(playerYaw));
    ctx.save();
    ctx.rotate(-dirAngle + Math.PI);
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#0b0f14';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5.5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5.5, 6);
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
