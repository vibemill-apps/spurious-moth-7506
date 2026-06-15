// Global state
let map;
let markersLayer;
let heatmapLayer;
let heatmapActive = false;
let allPoints = [];
let filteredPoints = [];

// Initialize map
function initMap() {
    map = L.map('map').setView([42.2756, -83.7375], 15);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);

    markersLayer = L.layerGroup().addTo(map); // always visible unless heatmap
    heatmapLayer = L.heatLayer([], { radius: 25, blur: 15, maxZoom: 17 }).addTo(map);
    heatmapLayer.setOpacity(0); // hidden initially

    // Toggle button
    document.getElementById('heatmap-toggle').addEventListener('click', toggleHeatmap);

    // Filter events
    document.getElementById('noise-filter').addEventListener('change', applyFiltersAndRender);
    document.getElementById('seats-filter').addEventListener('input', function(e) {
        document.getElementById('seats-value').textContent = e.target.value;
        applyFiltersAndRender();
    });
    document.querySelectorAll('.outlet-filter').forEach(cb => cb.addEventListener('change', applyFiltersAndRender));

    document.getElementById('refresh-btn').addEventListener('click', fetchData);

    // Initial fetch
    fetchData();
    // Auto-refresh every 10 seconds
    setInterval(fetchData, 10000);

    // Live camera simulation inside popups
    map.on('popupopen', function(e) {
        const popup = e.popup;
        const container = popup._container;
        const marker = e.popup._source;
        const point = marker._studymap_point;
        if (point && point.image_url && point.image_url.includes('unsplash')) {
            startLiveCamera(point, container);
        }
    });

    map.on('popupclose', function(e) {
        const container = e.popup._container;
        stopLiveCamera(container);
    });
}

function startLiveCamera(point, popupContainer) {
    const baseUrl = point.image_url.split('?')[0];
    const img = popupContainer.querySelector('img');
    if (!img) return;

    const updateImage = () => {
        img.style.opacity = 0;
        setTimeout(() => {
            img.src = `${baseUrl}?sig=${Math.floor(Math.random() * 99999)}`;
            img.onload = () => { img.style.opacity = 1; };
        }, 200);
    };

    const interval = setInterval(updateImage, 4000);
    popupContainer._liveCameraInterval = interval;
    // initial update immediately?
    // we can let the existing image be the first one, but we'll trigger an update after a short delay
    setTimeout(updateImage, 500);
}

function stopLiveCamera(popupContainer) {
    if (popupContainer._liveCameraInterval) {
        clearInterval(popupContainer._liveCameraInterval);
        delete popupContainer._liveCameraInterval;
    }
}

async function fetchData() {
    try {
        const res = await fetch('/api/points');
        const data = await res.json();
        allPoints = data;
        applyFiltersAndRender();
    } catch (err) {
        console.error('Failed to fetch points', err);
    }
}

function applyFiltersAndRender() {
    const noiseFilter = document.getElementById('noise-filter').value;
    const minSeats = parseInt(document.getElementById('seats-filter').value, 10);
    const selectedOutlets = Array.from(document.querySelectorAll('.outlet-filter:checked')).map(cb => cb.value);

    filteredPoints = allPoints.filter(p => {
        if (noiseFilter !== 'all' && p.noise_level !== noiseFilter) return false;
        if (p.seats_available < minSeats) return false;
        if (!selectedOutlets.includes(p.outlet_density)) return false;
        return true;
    });

    renderMarkers();
    renderHeatmap();
    renderList();
}

function renderMarkers() {
    markersLayer.clearLayers();
    filteredPoints.forEach(point => {
        const marker = L.marker([point.lat, point.lng])
            .bindPopup(popupContent(point));
        marker._studymap_point = point;  // attach point data for live camera
        marker.on('click', () => highlightListItem(point.id));
        markersLayer.addLayer(marker);
    });
    if (!heatmapActive) {
        markersLayer.setOpacity(1);
    } else {
        markersLayer.setOpacity(0);
    }
}

function renderHeatmap() {
    const heatData = filteredPoints.map(p => [p.lat, p.lng, p.occupancy / 100]); // intensity 0-1
    heatmapLayer.setLatLngs(heatData);
}

function renderList() {
    const list = document.getElementById('list');
    list.innerHTML = '';
    filteredPoints.forEach(point => {
        const li = document.createElement('li');
        li.id = `spot-${point.id}`;
        li.className = 'spot-item';
        li.innerHTML = `
            <div class="spot-info">
                <strong>${point.name}</strong>
                <span class="badge noise-${point.noise_level}">${point.noise_level}</span>
                <span>🔊 ${point.noise_db} dB</span>
                <span>🪑 ${point.seats_available}/${point.total_seats} seats</span>
                <span>📶 ${point.outlet_density}</span>
            </div>
            <div class="occupancy-bar">
                <div class="fill" style="width:${point.occupancy}%; background:${occupancyColor(point.occupancy)}"></div>
            </div>
        `;
        li.addEventListener('click', () => {
            flyToPoint(point);
            highlightListItem(point.id);
        });
        list.appendChild(li);
    });
}

function popupContent(point) {
    return `
        <div class="popup">
            <img src="${point.image_url}" alt="Live view" style="width:200px; height:150px; object-fit:cover;">
            <h3>${point.name}</h3>
            <p>${point.description}</p>
            <p><strong>Noise:</strong> ${point.noise_db} dB (${point.noise_level})</p>
            <p><strong>Available Seats:</strong> ${point.seats_available}/${point.total_seats}</p>
            <p><strong>Occupancy:</strong> ${point.occupancy}%</p>
            <p><strong>Outlets:</strong> ${point.outlet_density}</p>
        </div>
    `;
}

function flyToPoint(point) {
    map.flyTo([point.lat, point.lng], 17);
    // Open popup for the marker if it exists
    markersLayer.eachLayer(layer => {
        if (layer.getLatLng().lat === point.lat && layer.getLatLng().lng === point.lng) {
            layer.openPopup();
        }
    });
}

function highlightListItem(id) {
    document.querySelectorAll('.spot-item').forEach(li => li.classList.remove('active'));
    const target = document.getElementById(`spot-${id}`);
    if (target) {
        target.classList.add('active');
        target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
}

function toggleHeatmap() {
    heatmapActive = !heatmapActive;
    const btn = document.getElementById('heatmap-toggle');
    if (heatmapActive) {
        markersLayer.setOpacity(0);
        heatmapLayer.setOpacity(0.7);
        btn.innerHTML = '🔥 Heatmap On';
    } else {
        markersLayer.setOpacity(1);
        heatmapLayer.setOpacity(0);
        btn.innerHTML = '📍 Markers On';
    }
}

function occupancyColor(pct) {
    if (pct < 40) return '#2ecc71';
    if (pct < 70) return '#f1c40f';
    return '#e74c3c';
}

// Kick off
document.addEventListener('DOMContentLoaded', initMap);