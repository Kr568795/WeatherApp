// ===== ELEMENTS =====
const searchInput  = document.getElementById('search-input');
const clearBtn     = document.getElementById('clear-btn');
const autocomplete = document.getElementById('autocomplete');
const loaderEl     = document.getElementById('loader');
const errorBanner  = document.getElementById('error-banner');
const errorText    = document.getElementById('error-text');
const emptyState   = document.getElementById('empty-state');
const weatherPanel = document.getElementById('weather-panel');
const unitBtn      = document.getElementById('unit-btn');
const locationBtn  = document.getElementById('location-btn');
const bgScene      = document.getElementById('bg-scene');
const canvas       = document.getElementById('particle-canvas');

let isCelsius    = true;
let currentData  = null;
let clockInterval = null;
let acFocusIdx   = -1;
let acItems      = [];
let searchTimer  = null;

// ===== PARTICLES =====
const ctx = canvas.getContext('2d');
let particles = [];

function resizeCanvas() {
    canvas.width  = window.innerWidth;
    canvas.height = window.innerHeight;
}

function mkParticle() {
    return {
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: Math.random() * 1.5 + 0.4,
        dx: (Math.random() - 0.5) * 0.22,
        dy: (Math.random() - 0.5) * 0.22,
        a: Math.random() * 0.4 + 0.1
    };
}

(function initParticles() {
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    for (let i = 0; i < 90; i++) particles.push(mkParticle());
    (function draw() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        particles.forEach(p => {
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255,255,255,${p.a})`;
            ctx.fill();
            p.x += p.dx; p.y += p.dy;
            if (p.x < -5 || p.x > canvas.width + 5)  p.dx *= -1;
            if (p.y < -5 || p.y > canvas.height + 5) p.dy *= -1;
        });
        requestAnimationFrame(draw);
    })();
})();

// ===== SEARCH EVENTS =====
searchInput.addEventListener('input', () => {
    const v = searchInput.value.trim();
    clearBtn.classList.toggle('visible', v.length > 0);
    if (v.length < 2) { closeAC(); return; }
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => loadAC(v), 280);
});

searchInput.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown')  { e.preventDefault(); moveFocus(1); }
    else if (e.key === 'ArrowUp')   { e.preventDefault(); moveFocus(-1); }
    else if (e.key === 'Enter') {
        e.preventDefault();
        if (acFocusIdx >= 0 && acItems[acFocusIdx]) {
            pickSuggestion(acItems[acFocusIdx]);
        } else {
            const v = searchInput.value.trim();
            if (v) { closeAC(); fetchByName(v); }
        }
    } else if (e.key === 'Escape') closeAC();
});

clearBtn.addEventListener('click', () => {
    searchInput.value = '';
    clearBtn.classList.remove('visible');
    closeAC();
    searchInput.focus();
});

document.addEventListener('click', e => {
    if (!e.target.closest('.input-wrap')) closeAC();
});

function moveFocus(dir) {
    acFocusIdx = Math.max(-1, Math.min(acItems.length - 1, acFocusIdx + dir));
    document.querySelectorAll('.ac-item').forEach((el, i) =>
        el.classList.toggle('focused', i === acFocusIdx));
}

function closeAC() {
    autocomplete.classList.remove('open');
    acFocusIdx = -1; acItems = [];
}

// ===== AUTOCOMPLETE =====
async function loadAC(q) {
    try {
        const res  = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6`);
        const data = await res.json();
        if (!data.results?.length) { closeAC(); return; }
        acItems = data.results; acFocusIdx = -1;
        autocomplete.innerHTML = acItems.map((r, i) => `
            <div class="ac-item" data-i="${i}">
                <i class="fa-solid fa-location-dot"></i>
                <div>
                    <div class="ac-name">${r.name}${r.admin1 ? ', ' + r.admin1 : ''}</div>
                    <div class="ac-sub">${r.country || ''}</div>
                </div>
            </div>`).join('');
        autocomplete.classList.add('open');
        autocomplete.querySelectorAll('.ac-item').forEach((el, i) =>
            el.addEventListener('mousedown', e => { e.preventDefault(); pickSuggestion(acItems[i]); }));
    } catch { closeAC(); }
}

function pickSuggestion(r) {
    searchInput.value = r.name;
    clearBtn.classList.add('visible');
    closeAC();
    fetchByCoords(r.latitude, r.longitude, r.name, r.country || '', r.admin1 || '');
}

// ===== GEOLOCATION =====
locationBtn.addEventListener('click', () => {
    if (!navigator.geolocation) { showError('Geolocation not supported.'); return; }
    showLoader();
    navigator.geolocation.getCurrentPosition(
        p => fetchByCoords(p.coords.latitude, p.coords.longitude),
        () => { hideLoader(); showError('Could not access your location. Please allow location access.'); }
    );
});

// ===== UNIT TOGGLE =====
unitBtn.addEventListener('click', () => {
    isCelsius = !isCelsius;
    unitBtn.textContent = isCelsius ? '°C' : '°F';
    if (currentData) renderWeather(currentData);
});

// ===== FETCH =====
async function fetchByName(name) {
    showLoader();
    try {
        const res  = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1`);
        const data = await res.json();
        if (!data.results?.length) throw new Error('City not found');
        const { latitude, longitude, name: n, country, admin1 } = data.results[0];
        await fetchByCoords(latitude, longitude, n, country || '', admin1 || '');
    } catch (err) {
        hideLoader();
        showError(err.message === 'City not found'
            ? 'City not found. Check the spelling and try again.'
            : 'Could not fetch weather. Please try again.');
    }
}

async function fetchByCoords(lat, lon, name = '', country = '', region = '') {
    if (!name) name = `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`;
    showLoader();
    try {
        const url = `https://api.open-meteo.com/v1/forecast` +
            `?latitude=${lat}&longitude=${lon}` +
            `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code` +
            `,wind_speed_10m,wind_direction_10m,surface_pressure,visibility,uv_index` +
            `&hourly=temperature_2m,weather_code,precipitation_probability` +
            `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max` +
            `&wind_speed_unit=kmh&forecast_days=7&timezone=auto`;

        const res  = await fetch(url);
        const data = await res.json();
        data._name    = name;
        data._country = [region, country].filter(Boolean).join(', ');
        currentData   = data;
        renderWeather(data);
        hideLoader(); hideError(); showPanel();
        localStorage.setItem('wf_last', JSON.stringify({ lat, lon, name, country, region }));
    } catch {
        hideLoader();
        showError('Failed to retrieve weather data. Please try again.');
    }
}

// ===== RENDER =====
function renderWeather(data) {
    const c      = data.current;
    const d      = data.daily;
    const h      = data.hourly;
    const utcOff = data.utc_offset_seconds ?? 0;

    // Location-aware "now": use UTC methods on (now + utcOff)
    const locD = locDate(utcOff);
    const isDay = c.is_day === 1;

    const cvt  = t => isCelsius ? Math.round(t) : Math.round(t * 9 / 5 + 32);
    const unit = isCelsius ? '°C' : '°F';

    // City / date
    document.getElementById('city-name').textContent      = data._name;
    document.getElementById('country-region').textContent = data._country;
    document.getElementById('local-date').textContent     = formatLocDate(locD);
    document.getElementById('is-day-label').innerHTML     = isDay
        ? '<i class="fa-regular fa-sun"></i> Daytime'
        : '<i class="fa-regular fa-moon"></i> Nighttime';

    // Live clock
    startClock(utcOff);

    // Temperature
    document.getElementById('temp-val').textContent          = cvt(c.temperature_2m);
    document.getElementById('deg-unit').textContent          = unit;
    document.getElementById('condition-text').textContent    = getCondition(c.weather_code);
    document.getElementById('feels-like-text').textContent   = `Feels like ${cvt(c.apparent_temperature)}${unit}`;
    document.getElementById('temp-max').textContent          = cvt(d.temperature_2m_max[0]);
    document.getElementById('temp-min').textContent          = cvt(d.temperature_2m_min[0]);
    document.getElementById('precip-prob').textContent       = d.precipitation_probability_max[0] ?? '—';
    document.getElementById('hero-icon').className           = getIconClass(c.weather_code, isDay);

    // Stats
    document.getElementById('s-humidity').textContent    = `${c.relative_humidity_2m}%`;
    document.getElementById('s-wind').textContent        = `${Math.round(c.wind_speed_10m)} km/h`;
    document.getElementById('s-winddir').textContent     = `${cardinalDir(c.wind_direction_10m)} (${c.wind_direction_10m}°)`;
    document.getElementById('s-visibility').textContent  = c.visibility != null
        ? `${(c.visibility / 1000).toFixed(1)} km` : '—';
    document.getElementById('s-uv').textContent          = c.uv_index != null
        ? `${c.uv_index} – ${uvLabel(c.uv_index)}` : '—';
    document.getElementById('s-pressure').textContent    = `${Math.round(c.surface_pressure)} hPa`;

    // Sun arc
    document.getElementById('sunrise-val').textContent = isoTimeStr(d.sunrise[0]);
    document.getElementById('sunset-val').textContent  = isoTimeStr(d.sunset[0]);
    updateArc(d.sunrise[0], d.sunset[0], utcOff);
    const srM = isoToMinutes(d.sunrise[0]);
    const ssM = isoToMinutes(d.sunset[0]);
    const dayH = Math.floor((ssM - srM) / 60), dayMin = (ssM - srM) % 60;
    document.getElementById('daylight-label').textContent = `${dayH}h ${dayMin}m of daylight`;

    // Hourly (next 24h from current location hour)
    const curIdx  = findCurHourIdx(h.time, utcOff);
    const hourlyEl = document.getElementById('hourly-list');
    hourlyEl.innerHTML = '';
    for (let i = curIdx; i < curIdx + 24 && i < h.time.length; i++) {
        const isCur = i === curIdx;
        const pp    = h.precipitation_probability[i];
        const el    = document.createElement('div');
        el.className = `hourly-item${isCur ? ' now' : ''}`;
        el.innerHTML = `
            <span class="h-time">${isCur ? 'Now' : isoTimeStr(h.time[i])}</span>
            <i class="${getIconClass(h.weather_code[i], isDay)} h-icon"></i>
            <span class="h-temp">${cvt(h.temperature_2m[i])}°</span>
            ${pp ? `<span class="h-precip"><i class="fa-solid fa-droplet"></i>${pp}%</span>` : ''}`;
        hourlyEl.appendChild(el);
    }

    // 7-day forecast
    const dailyEl = document.getElementById('daily-list');
    dailyEl.innerHTML = '';
    d.time.forEach((ds, i) => {
        const el = document.createElement('div');
        el.className = 'daily-item';
        el.innerHTML = `
            <span class="d-day">${i === 0 ? 'Today' : dayName(ds)}</span>
            <i class="${getIconClass(d.weather_code[i], true)} d-icon"></i>
            <span class="d-desc">${getCondition(d.weather_code[i])}</span>
            <div class="d-temps">
                <span class="d-max">${cvt(d.temperature_2m_max[i])}°</span>
                <span class="d-min">${cvt(d.temperature_2m_min[i])}°</span>
            </div>`;
        dailyEl.appendChild(el);
    });

    document.getElementById('update-time').textContent =
        `Last updated at ${isoTimeStr(null, utcOff)} location time`;

    setTheme(c.weather_code, isDay);
}

// ===== SUN ARC =====
function updateArc(sunriseStr, sunsetStr, utcOff) {
    const srM   = isoToMinutes(sunriseStr);
    const ssM   = isoToMinutes(sunsetStr);
    const d     = locDate(utcOff);
    const nowM  = d.getUTCHours() * 60 + d.getUTCMinutes();
    const pct   = Math.max(0, Math.min(1, (nowM - srM) / (ssM - srM)));

    // Quadratic bezier: P0=(10,75) P1=(100,5) P2=(190,75)
    const t  = pct;
    const cx = (1-t)*(1-t)*10 + 2*(1-t)*t*100 + t*t*190;
    const cy = (1-t)*(1-t)*75 + 2*(1-t)*t*5   + t*t*75;

    const ARC_LEN = 220;
    const prog = document.getElementById('arc-progress');
    const dot  = document.getElementById('arc-sun-dot');
    if (prog) prog.style.strokeDashoffset = ARC_LEN - ARC_LEN * pct;
    if (dot)  { dot.setAttribute('cx', cx.toFixed(2)); dot.setAttribute('cy', cy.toFixed(2)); }
}

// ===== LIVE CLOCK =====
function startClock(utcOff) {
    clearInterval(clockInterval);
    function tick() {
        const d = locDate(utcOff);
        document.getElementById('live-clock').textContent =
            `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
    }
    tick();
    clockInterval = setInterval(tick, 1000);
}

// ===== BACKGROUND THEME =====
function setTheme(code, isDay) {
    bgScene.className = 'bg-scene ' + resolveTheme(code, isDay);
}

function resolveTheme(code, isDay) {
    if (!isDay) return code >= 2 ? 'theme-night-cloudy' : 'theme-night';
    if (code === 0)                      return 'theme-sunny';
    if (code <= 2)                       return 'theme-partly-cloudy';
    if (code === 3)                      return 'theme-cloudy';
    if (code >= 45 && code <= 48)        return 'theme-foggy';
    if (code >= 51 && code <= 57)        return 'theme-drizzle';
    if (code >= 61 && code <= 82)        return 'theme-rain';
    if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) return 'theme-snow';
    if (code >= 95)                      return 'theme-thunderstorm';
    return 'theme-cloudy';
}

// ===== WEATHER LOOKUP TABLES =====
const CONDITIONS = {
    0:'Clear Sky', 1:'Mainly Clear', 2:'Partly Cloudy', 3:'Overcast',
    45:'Fog', 48:'Icy Fog',
    51:'Light Drizzle', 53:'Drizzle', 55:'Heavy Drizzle',
    56:'Freezing Drizzle', 57:'Heavy Freezing Drizzle',
    61:'Light Rain', 63:'Rain', 65:'Heavy Rain',
    66:'Freezing Rain', 67:'Heavy Freezing Rain',
    71:'Light Snow', 73:'Snow', 75:'Heavy Snow', 77:'Snow Grains',
    80:'Light Showers', 81:'Showers', 82:'Heavy Showers',
    85:'Snow Showers', 86:'Heavy Snow Showers',
    95:'Thunderstorm', 96:'Thunderstorm + Hail', 99:'Severe Thunderstorm'
};

const ICONS = {
    day: {
        0:'fa-solid fa-sun', 1:'fa-solid fa-cloud-sun', 2:'fa-solid fa-cloud-sun',
        3:'fa-solid fa-cloud', 45:'fa-solid fa-smog', 48:'fa-solid fa-smog',
        51:'fa-solid fa-cloud-drizzle', 53:'fa-solid fa-cloud-drizzle', 55:'fa-solid fa-cloud-drizzle',
        56:'fa-solid fa-cloud-drizzle', 57:'fa-solid fa-cloud-drizzle',
        61:'fa-solid fa-cloud-rain', 63:'fa-solid fa-cloud-rain', 65:'fa-solid fa-cloud-showers-heavy',
        66:'fa-solid fa-cloud-showers-heavy', 67:'fa-solid fa-cloud-showers-heavy',
        71:'fa-solid fa-snowflake', 73:'fa-solid fa-snowflake', 75:'fa-solid fa-snowflake',
        77:'fa-solid fa-snowflake', 80:'fa-solid fa-cloud-showers-heavy',
        81:'fa-solid fa-cloud-showers-heavy', 82:'fa-solid fa-cloud-showers-heavy',
        85:'fa-solid fa-snowflake', 86:'fa-solid fa-snowflake',
        95:'fa-solid fa-bolt', 96:'fa-solid fa-bolt', 99:'fa-solid fa-bolt'
    }
};
ICONS.night = { ...ICONS.day, 0:'fa-solid fa-moon', 1:'fa-solid fa-cloud-moon', 2:'fa-solid fa-cloud-moon' };

function getCondition(code) { return CONDITIONS[code] ?? 'Unknown'; }
function getIconClass(code, isDay) {
    return (isDay ? ICONS.day : ICONS.night)[code] ?? 'fa-solid fa-cloud';
}
function cardinalDir(deg) {
    return ['N','NE','E','SE','S','SW','W','NW'][Math.round(deg / 45) % 8];
}
function uvLabel(uv) {
    if (uv <= 2) return 'Low'; if (uv <= 5) return 'Moderate';
    if (uv <= 7) return 'High'; if (uv <= 10) return 'Very High'; return 'Extreme';
}

// ===== DATE / TIME HELPERS =====
// Returns a Date where getUTC* methods give the local time at the searched location
function locDate(utcOff) {
    return new Date(Date.now() + utcOff * 1000);
}

// Extract "HH:MM" from ISO string "YYYY-MM-DDTHH:MM" directly (no timezone conversion)
function isoTimeStr(isoStr, utcOffFallback) {
    if (isoStr === null && utcOffFallback != null) {
        const d = locDate(utcOffFallback);
        return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
    }
    const t = (isoStr || '').split('T')[1];
    return t ? t.substring(0, 5) : '—';
}

function isoToMinutes(isoStr) {
    const t = (isoStr || '').split('T')[1] || '00:00';
    const [h, m] = t.split(':').map(Number);
    return h * 60 + (m || 0);
}

function findCurHourIdx(times, utcOff) {
    const d  = locDate(utcOff);
    const y  = d.getUTCFullYear();
    const mo = pad(d.getUTCMonth() + 1);
    const dy = pad(d.getUTCDate());
    const hr = pad(d.getUTCHours());
    const target = `${y}-${mo}-${dy}T${hr}:00`;
    const idx = times.indexOf(target);
    return idx >= 0 ? idx : 0;
}

function formatLocDate(d) {
    return d.toLocaleDateString('en-US', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
        timeZone: 'UTC'
    });
}

function dayName(dateStr) {
    return new Date(dateStr + 'T12:00:00Z').toLocaleDateString('en-US', {
        weekday: 'long', timeZone: 'UTC'
    });
}

function pad(n) { return String(n).padStart(2, '0'); }

// ===== UI STATE =====
function showLoader()  { loaderEl.classList.add('active'); hideError(); }
function hideLoader()  { loaderEl.classList.remove('active'); }
function showError(msg = 'Something went wrong.') {
    errorText.textContent = msg;
    errorBanner.classList.add('active');
    hidePanel();
}
function hideError()  { errorBanner.classList.remove('active'); }
function showPanel()  { emptyState.classList.add('hidden'); weatherPanel.classList.add('active'); }
function hidePanel()  { weatherPanel.classList.remove('active'); }

// ===== INIT =====
(function init() {
    const saved = localStorage.getItem('wf_last');
    if (!saved) return;
    try {
        const { lat, lon, name, country, region } = JSON.parse(saved);
        searchInput.value = name;
        clearBtn.classList.add('visible');
        fetchByCoords(lat, lon, name, country, region);
    } catch { /* ignore */ }
})();
