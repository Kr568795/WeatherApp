const form = document.getElementById("search-form");
const input = document.getElementById("search-input");

const cityNameEl = document.getElementById("city-name");
const tempEl = document.getElementById("temperature");
const conditionEl = document.getElementById("weather-condition");
const windEl = document.getElementById("wind");
const iconEl = document.getElementById("weather-icon");

const loadingEl = document.querySelector(".loading");
const errorEl = document.querySelector(".error");

form.addEventListener("submit", (e) => {
    e.preventDefault();
    const city = input.value.trim();
    if (city) {
        fetchWeather(city);
    }
});

async function fetchWeather(city) {
    try {
        showLoading();

        // 1. Геокодиране (град → координати)
        const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${city}`);
        const geoData = await geoRes.json();

        if (!geoData.results) {
            throw new Error("City not found");
        }

        const { latitude, longitude, name } = geoData.results[0];

        // 2. Взимане на времето
        const weatherRes = await fetch(
            `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current_weather=true`
        );

        const weatherData = await weatherRes.json();

        displayWeather(name, weatherData.current_weather);

        hideLoading();
    } catch (err) {
        showError();
        hideLoading();
    }
}

function displayWeather(city, data) {
    cityNameEl.textContent = city;
    tempEl.textContent = data.temperature + "°C";
    windEl.textContent = "Wind: " + data.windspeed + " km/h";

    conditionEl.textContent = getWeatherCondition(data.weathercode);
    iconEl.className = getWeatherIcon(data.weathercode);
}

function getWeatherCondition(code) {
    const conditions = {
        0: "Clear sky",
        1: "Mainly clear",
        2: "Cloudy",
        3: "Overcast",
        61: "Rain",
        71: "Snow"
    };

    return conditions[code] || "Unknown";
}

function getWeatherIcon(code) {
    const icons = {
        0: "fa-solid fa-sun",
        1: "fa-solid fa-cloud-sun",
        2: "fa-solid fa-cloud",
        3: "fa-solid fa-cloud",
        61: "fa-solid fa-cloud-rain",
        71: "fa-solid fa-snowflake"
    };

    return icons[code] || "fa-solid fa-cloud";
}

function showLoading() {
    loadingEl.style.display = "block";
    errorEl.style.display = "none";
}

function hideLoading() {
    loadingEl.style.display = "none";
}

function showError() {
    errorEl.style.display = "block";
}