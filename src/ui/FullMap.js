import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { worldToLatLon, latLonToWorld } from '../world/GeoProjection.js';

/**
 * Full-screen interactive Leaflet + OpenStreetMap viewer for GTA AURAIYA.
 * Shares GeoProjection.js with the 3D world and minimap so player position,
 * roads, and landmark pins remain synchronized. Falls back cleanly to our
 * real OSM GeoJSON road vectors if map tiles cannot be reached offline.
 */
export class FullMap {
  constructor(containerEl, statusEl, { onTeleport } = {}) {
    this.containerEl = containerEl;
    this.statusEl = statusEl;
    this.onTeleport = onTeleport;
    this.map = null;
    this.playerMarker = null;
    this.tileErrorCount = 0;
    this.initialized = false;
    this.landmarkLayer = null;
    this.roadLayer = null;
  }

  init(osmData, landmarks = []) {
    if (this.initialized || !this.containerEl) return;
    try {
      this.map = L.map(this.containerEl, {
        center: [26.4660, 79.5125],
        zoom: 13,
        minZoom: 10,
        maxZoom: 19,
        zoomControl: false,
        attributionControl: true,
      });

      const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors',
      });

      tiles.on('tileerror', () => {
        this.tileErrorCount += 1;
        if (this.tileErrorCount >= 2 && this.statusEl) {
          this.statusEl.textContent = 'OSM map tiles unavailable — displaying verified offline Auraiya road vectors.';
          this.statusEl.classList.remove('hidden');
        }
      });

      tiles.on('tileload', () => {
        if (this.statusEl && this.tileErrorCount < 2) {
          this.statusEl.classList.add('hidden');
        }
      });

      tiles.addTo(this.map);

      // Draw real OSM highway polylines directly from the game's shared projection
      this.roadLayer = L.layerGroup().addTo(this.map);
      if (osmData?.roads) {
        for (const r of osmData.roads) {
          const latlngs = (r.pts || r.points || []).map(([wx, wz]) => {
            const { lat, lon } = worldToLatLon(wx, wz);
            return [lat, lon];
          });
          if (latlngs.length < 2) continue;
          const isMain = r.cls === 'trunk' || r.cls === 'primary';
          L.polyline(latlngs, {
            color: r.cls === 'trunk' ? '#f59e0b' : r.cls === 'primary' ? '#fbbf24' : '#94a3b8',
            weight: isMain ? 3.5 : 2,
            opacity: 0.78,
          }).addTo(this.roadLayer);
        }
      }
      if (osmData?.regional?.nh19) {
        for (const line of osmData.regional.nh19) {
          const latlngs = line.map(([wx, wz]) => {
            const { lat, lon } = worldToLatLon(wx, wz);
            return [lat, lon];
          });
          L.polyline(latlngs, { color: '#f59e0b', weight: 4, opacity: 0.85, dashArray: '6,4' }).addTo(this.roadLayer);
        }
      }
      if (osmData?.regional?.yamuna) {
        for (const line of osmData.regional.yamuna) {
          const latlngs = line.map(([wx, wz]) => {
            const { lat, lon } = worldToLatLon(wx, wz);
            return [lat, lon];
          });
          L.polyline(latlngs, { color: '#0ea5e9', weight: 5, opacity: 0.72 }).addTo(this.roadLayer);
        }
      }

      // Landmark markers layer
      this.landmarkLayer = L.layerGroup().addTo(this.map);
      this.setLandmarks(landmarks);

      this.initialized = true;
    } catch (err) {
      console.error('[FullMap] Leaflet init failed:', err);
      if (this.statusEl) {
        this.statusEl.textContent = `Map failed to initialize: ${err.message || err}`;
        this.statusEl.classList.remove('hidden');
      }
    }
  }

  setLandmarks(landmarks = []) {
    if (!this.landmarkLayer) return;
    this.landmarkLayer.clearLayers();
    for (const lm of landmarks) {
      const color =
        lm.category === 'temple' ? '#f97316'
          : lm.category === 'school' ? '#22c55e'
            : lm.category === 'hospital' ? '#ef4444'
              : lm.category === 'junction' ? '#f59e0b'
                : '#38bdf8';

      const marker = L.circleMarker([lm.lat, lm.lon], {
        radius: lm.playable ? 8 : 6,
        color: '#0b0f14',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95,
      });

      const badge = lm.verified ? 'OSM' : 'EST';
      const popupWrap = document.createElement('div');
      popupWrap.className = 'map-popup';
      popupWrap.innerHTML = `
        <div class="map-popup-title">${lm.name} <span class="loc-badge ${lm.verified ? 'is-osm' : 'is-ph'}">${badge}</span></div>
        <div class="map-popup-meta">${lm.lat.toFixed(5)}°N, ${lm.lon.toFixed(5)}°E<br/>${lm.note || ''}</div>
      `;
      if (lm.playable && this.onTeleport) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'loc-go-btn map-popup-go';
        btn.textContent = 'GO HERE';
        btn.addEventListener('click', () => {
          const w = latLonToWorld(lm.lat, lm.lon);
          this.onTeleport(lm.spawnX ?? w.x, lm.spawnZ ?? w.z, lm.name, lm.yaw ?? 0);
        });
        popupWrap.appendChild(btn);
      }
      marker.bindPopup(popupWrap);
      marker.bindTooltip(lm.name, { direction: 'top', offset: [0, -8] });
      marker.addTo(this.landmarkLayer);
    }
  }

  open(focusPos, headingRad = 0) {
    if (!this.map) return;
    // Wait for modal layout flush before invalidating Leaflet viewport size
    setTimeout(() => {
      if (!this.map) return;
      this.map.invalidateSize(true);
      this.updatePlayer(focusPos, headingRad, true);
    }, 60);
  }

  updatePlayer(focusPos, headingRad = 0, recenter = false) {
    if (!this.map || !focusPos) return;
    const { lat, lon } = worldToLatLon(focusPos.x, focusPos.z);
    const deg = Math.round((headingRad * 180) / Math.PI);
    const icon = L.divIcon({
      className: 'map-player-icon',
      html: `<div class="map-player-arrow" style="transform:rotate(${deg}deg)"><i class="fa-solid fa-location-arrow"></i></div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });
    if (!this.playerMarker) {
      this.playerMarker = L.marker([lat, lon], { icon, zIndexOffset: 1000 }).addTo(this.map);
      this.playerMarker.bindTooltip('You', { direction: 'bottom', offset: [0, 10] });
    } else {
      this.playerMarker.setLatLng([lat, lon]);
      this.playerMarker.setIcon(icon);
    }
    if (recenter) {
      this.map.setView([lat, lon], Math.max(this.map.getZoom(), 13), { animate: false });
    }
  }

  zoomIn() {
    if (this.map) this.map.zoomIn();
  }

  zoomOut() {
    if (this.map) this.map.zoomOut();
  }

  centerOn(lat, lon, zoom = 15) {
    if (this.map) this.map.setView([lat, lon], zoom, { animate: true });
  }
}
