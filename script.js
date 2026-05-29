/**
 * Weather Dashboard
 * Fetches real-time weather data using the Open-Meteo API
 * Features: Async/await, comprehensive error handling, search functionality
 */

// Configuration
const CONFIG = {
    // Using Open-Meteo API (free, no API key required)
    GEOCODING_API: 'https://geocoding-api.open-meteo.com/v1/search',
    WEATHER_API: 'https://api.open-meteo.com/v1/forecast',
    TIMEOUT: 10000, // 10 seconds
};

// DOM Elements
const elements = {
    cityInput: document.getElementById('cityInput'),
    searchBtn: document.getElementById('searchBtn'),
    refreshBtn: document.getElementById('refreshBtn'),
    searchSuggestions: document.getElementById('searchSuggestions'),
    loadingSpinner: document.getElementById('loadingSpinner'),
    errorMessage: document.getElementById('errorMessage'),
    weatherContainer: document.getElementById('weatherContainer'),
    noDataState: document.getElementById('noDataState'),
    // Weather display elements
    cityName: document.getElementById('cityName'),
    countryName: document.getElementById('countryName'),
    lastUpdated: document.getElementById('lastUpdated'),
    temperature: document.getElementById('temperature'),
    weatherIcon: document.getElementById('weatherIcon'),
    weatherDescription: document.getElementById('weatherDescription'),
    feelsLike: document.getElementById('feelsLike'),
    humidity: document.getElementById('humidity'),
    windSpeed: document.getElementById('windSpeed'),
    pressure: document.getElementById('pressure'),
    visibility: document.getElementById('visibility'),
    cloudCover: document.getElementById('cloudCover'),
    uvIndex: document.getElementById('uvIndex'),
    sunrise: document.getElementById('sunrise'),
    sunset: document.getElementById('sunset'),
};

// State Management
const state = {
    currentCity: null,
    currentWeather: null,
    isLoading: false,
    searchCache: {}, // Cache for geocoding results
};

/**
 * Utility: Show/Hide UI elements
 */
function showElement(element, show = true) {
    if (show) {
        element.classList.remove('hidden');
    } else {
        element.classList.add('hidden');
    }
}

/**
 * Utility: Display error message with auto-hide
 * @param {string} message - Error message to display
 * @param {number} duration - Duration to show message (ms)
 */
function showError(message, duration = 5000) {
    showElement(elements.errorMessage, true);
    elements.errorMessage.textContent = message;
    
    // Auto-hide after duration
    setTimeout(() => {
        showElement(elements.errorMessage, false);
    }, duration);
}

/**
 * Utility: Show loading state
 */
function showLoading(show = true) {
    state.isLoading = show;
    showElement(elements.loadingSpinner, show);
    if (show) {
        // When showing loading, hide both weather and no-data states
        showElement(elements.weatherContainer, false);
        showElement(elements.noDataState, false);
    }
    // When hiding loading, let other functions handle visibility
}

/**
 * Utility: Fetch with timeout
 * Implements timeout functionality for fetch requests
 * @param {string} url - URL to fetch
 * @param {object} options - Fetch options
 * @param {number} timeout - Timeout in milliseconds
 * @returns {Promise} - Fetch response promise
 */
async function fetchWithTimeout(url, options = {}, timeout = CONFIG.TIMEOUT) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    try {
        const response = await fetch(url, {
            ...options,
            signal: controller.signal,
        });
        clearTimeout(timeoutId);
        return response;
    } catch (error) {
        clearTimeout(timeoutId);
        if (error.name === 'AbortError') {
            throw new Error('Request timeout. The server took too long to respond.');
        }
        throw error;
    }
}

/**
 * Get weather icon emoji based on WMO code
 * WMO codes: https://www.open-meteo.com/en/docs
 * @param {number} wmoCode - WMO weather code
 * @param {boolean} isDay - Is it daytime
 * @returns {string} - Weather emoji
 */
function getWeatherEmoji(wmoCode, isDay = true) {
    const weatherMap = {
        0: isDay ? '☀️' : '🌙', // Clear
        1: isDay ? '🌤️' : '🌤️', // Mostly clear
        2: '⛅', // Partly cloudy
        3: '☁️', // Overcast
        45: '🌫️', // Foggy
        48: '🌫️', // Foggy with rime
        51: '🌧️', // Light drizzle
        53: '🌧️', // Moderate drizzle
        55: '🌧️', // Dense drizzle
        61: '🌧️', // Slight rain
        63: '🌧️', // Moderate rain
        65: '⛈️', // Heavy rain
        71: '❄️', // Slight snow
        73: '❄️', // Moderate snow
        75: '❄️', // Heavy snow
        77: '❄️', // Snow grains
        80: '🌧️', // Slight rain showers
        81: '🌧️', // Moderate rain showers
        82: '⛈️', // Violent rain showers
        85: '🌨️', // Slight snow showers
        86: '🌨️', // Heavy snow showers
        95: '⛈️', // Thunderstorm
        96: '⛈️', // Thunderstorm with hail
        99: '⛈️', // Thunderstorm with hail
    };
    return weatherMap[wmoCode] || '🌤️';
}

/**
 * Get weather description based on WMO code
 * @param {number} wmoCode - WMO weather code
 * @returns {string} - Weather description
 */
function getWeatherDescription(wmoCode) {
    const descriptions = {
        0: 'Clear sky',
        1: 'Mainly clear',
        2: 'Partly cloudy',
        3: 'Overcast',
        45: 'Foggy',
        48: 'Foggy with rime',
        51: 'Light drizzle',
        53: 'Moderate drizzle',
        55: 'Dense drizzle',
        61: 'Slight rain',
        63: 'Moderate rain',
        65: 'Heavy rain',
        71: 'Slight snow',
        73: 'Moderate snow',
        75: 'Heavy snow',
        77: 'Snow grains',
        80: 'Slight rain showers',
        81: 'Moderate rain showers',
        82: 'Violent rain showers',
        85: 'Slight snow showers',
        86: 'Heavy snow showers',
        95: 'Thunderstorm',
        96: 'Thunderstorm with hail',
        99: 'Thunderstorm with hail',
    };
    return descriptions[wmoCode] || 'Unknown weather';
}

/**
 * Format time string (HH:MM)
 * @param {string} dateTimeString - ISO datetime string
 * @returns {string} - Formatted time
 */
function formatTime(dateTimeString) {
    const date = new Date(dateTimeString);
    return date.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
    });
}

/**
 * Format current time for "last updated"
 * @returns {string} - Formatted current time
 */
function getCurrentTime() {
    const now = new Date();
    return now.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
    });
}

/**
 * Search for cities (Geocoding)
 * Uses Open-Meteo Geocoding API to get city coordinates
 * @param {string} cityName - City name to search
 * @returns {Promise<Array>} - Array of city results
 */
async function searchCities(cityName) {
    try {
        // Validate input
        if (!cityName || cityName.trim().length < 2) {
            return [];
        }

        const trimmedName = cityName.trim();

        // Check cache first
        if (state.searchCache[trimmedName]) {
            return state.searchCache[trimmedName];
        }

        // Build URL with search parameters
        const url = new URL(CONFIG.GEOCODING_API);
        url.searchParams.append('name', trimmedName);
        url.searchParams.append('count', '10');
        url.searchParams.append('language', 'en');
        url.searchParams.append('format', 'json');

        console.log('🔍 Searching for cities:', trimmedName);

        // Fetch with timeout
        const response = await fetchWithTimeout(url.toString());

        // Handle HTTP errors
        if (!response.ok) {
            throw new Error(
                `Geocoding API error: ${response.status} ${response.statusText}`
            );
        }

        // Parse JSON response
        const data = await response.json();

        // Validate response structure
        if (!data.results || !Array.isArray(data.results)) {
            return [];
        }

        // Transform results
        const results = data.results.map((result) => ({
            name: result.name,
            country: result.country || '',
            latitude: result.latitude,
            longitude: result.longitude,
            admin1: result.admin1 || '', // State/Province
        }));

        // Cache results
        state.searchCache[trimmedName] = results;

        return results;
    } catch (error) {
        console.error('❌ Error searching cities:', error);
        throw new Error(`Failed to search cities: ${error.message}`);
    }
}

/**
 * Display search suggestions
 * @param {Array} suggestions - Array of city suggestions
 */
function displaySearchSuggestions(suggestions) {
    const container = elements.searchSuggestions;

    // Clear previous suggestions
    container.innerHTML = '';

    if (suggestions.length === 0) {
        container.classList.remove('show');
        return;
    }

    // Create suggestion items
    suggestions.forEach((suggestion) => {
        const item = document.createElement('div');
        item.className = 'suggestion-item';
        item.textContent = `${suggestion.name}, ${suggestion.country}`;
        item.dataset.latitude = suggestion.latitude;
        item.dataset.longitude = suggestion.longitude;
        item.dataset.name = suggestion.name;
        item.dataset.country = suggestion.country;

        // Add click handler
        item.addEventListener('click', () => {
            selectSuggestion(suggestion);
        });

        container.appendChild(item);
    });

    container.classList.add('show');
}

/**
 * Handle suggestion selection
 * @param {object} suggestion - Selected city suggestion
 */
async function selectSuggestion(suggestion) {
    elements.cityInput.value = `${suggestion.name}, ${suggestion.country}`;
    elements.searchSuggestions.classList.remove('show');

    // Fetch weather for selected city
    await fetchWeather(suggestion.latitude, suggestion.longitude, suggestion.name, suggestion.country);
}

/**
 * Fetch weather data from Open-Meteo API
 * @param {number} latitude - City latitude
 * @param {number} longitude - City longitude
 * @param {string} cityName - City name for display
 * @param {string} country - Country name for display
 */
async function fetchWeather(latitude, longitude, cityName, country) {
    try {
        showLoading(true);

        // Build weather API URL
        const url = new URL(CONFIG.WEATHER_API);
        url.searchParams.append('latitude', latitude);
        url.searchParams.append('longitude', longitude);
        url.searchParams.append('current', 'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,pressure_msl,visibility,cloud_cover,is_day,weather_code,uv_index');
        url.searchParams.append('timezone', 'auto');
        url.searchParams.append('daily', 'sunrise,sunset');

        console.log('🌤️ Fetching weather for:', cityName, country);

        // Fetch weather data with timeout
        const response = await fetchWithTimeout(url.toString());

        // Handle HTTP errors
        if (!response.ok) {
            throw new Error(
                `Weather API error: ${response.status} ${response.statusText}`
            );
        }

        // Parse JSON response
        const data = await response.json();

        // Validate response structure
        if (!data.current) {
            throw new Error('Invalid weather data received from API');
        }

        // Process and display weather data
        processWeatherData(data, cityName, country);
        showLoading(false);

    } catch (error) {
        console.error('❌ Error fetching weather:', error);
        showLoading(false);
        showError(`Failed to fetch weather: ${error.message}`);
    }
}

/**
 * Process and display weather data
 * Parses nested JSON and updates DOM with weather information
 * @param {object} data - Weather data from API
 * @param {string} cityName - City name for display
 * @param {string} country - Country name for display
 */
function processWeatherData(data, cityName, country) {
    try {
        // Extract current weather data (nested JSON parsing)
        const current = data.current;
        const daily = data.daily || {};

        // Calculate UV index severity
        const uvIndexValue = current.uv_index || 0;
        let uvIndexText = `${uvIndexValue.toFixed(1)}`;
        if (uvIndexValue > 8) uvIndexText += ' (Very High)';
        else if (uvIndexValue > 6) uvIndexText += ' (High)';
        else if (uvIndexValue > 3) uvIndexText += ' (Moderate)';
        else uvIndexText += ' (Low)';

        // Get weather emoji and description
        const weatherEmoji = getWeatherEmoji(current.weather_code, current.is_day);
        const weatherDescription = getWeatherDescription(current.weather_code);

        // Update DOM with weather information
        elements.cityName.textContent = cityName;
        elements.countryName.textContent = country;
        elements.lastUpdated.textContent = `Updated: ${getCurrentTime()}`;
        elements.temperature.textContent = Math.round(current.temperature_2m);
        elements.weatherIcon.textContent = weatherEmoji;
        elements.weatherDescription.textContent = weatherDescription;
        elements.feelsLike.textContent = Math.round(current.apparent_temperature);
        elements.humidity.textContent = `${current.relative_humidity_2m}%`;
        elements.windSpeed.textContent = `${Math.round(current.wind_speed_10m)} km/h`;
        elements.pressure.textContent = `${current.pressure_msl} mb`;
        elements.visibility.textContent = `${(current.visibility / 1000).toFixed(1)} km`;
        elements.cloudCover.textContent = `${current.cloud_cover}%`;
        elements.uvIndex.textContent = uvIndexText;

        // Display sun times if available
        if (daily.sunrise && daily.sunrise.length > 0) {
            elements.sunrise.textContent = formatTime(daily.sunrise[0]);
        }
        if (daily.sunset && daily.sunset.length > 0) {
            elements.sunset.textContent = formatTime(daily.sunset[0]);
        }

        // Update state and show results
        state.currentCity = { cityName, country, latitude: data.latitude, longitude: data.longitude };
        state.currentWeather = data;

        // Show weather container
        showElement(elements.weatherContainer, true);
        showElement(elements.noDataState, false);

        console.log('✅ Weather data displayed successfully');

    } catch (error) {
        console.error('❌ Error processing weather data:', error);
        showError(`Error processing weather data: ${error.message}`);
    }
}

/**
 * Event: Search input with debouncing
 * Shows suggestions as user types
 */
let searchTimeout;
elements.cityInput.addEventListener('input', async (e) => {
    clearTimeout(searchTimeout);
    const value = e.target.value;

    if (value.length < 2) {
        elements.searchSuggestions.classList.remove('show');
        return;
    }

    // Debounce search to avoid too many requests
    searchTimeout = setTimeout(async () => {
        try {
            const suggestions = await searchCities(value);
            displaySearchSuggestions(suggestions);
        } catch (error) {
            console.error('❌ Search error:', error);
            showError(error.message);
        }
    }, 300);
});

/**
 * Event: Search button click
 */
elements.searchBtn.addEventListener('click', async () => {
    const cityInput = elements.cityInput.value.trim();

    if (!cityInput) {
        showError('Please enter a city name');
        return;
    }

    try {
        const suggestions = await searchCities(cityInput);

        if (suggestions.length === 0) {
            showError('City not found. Please try another city.');
            return;
        }

        // Use first result
        const firstResult = suggestions[0];
        selectSuggestion(firstResult);

    } catch (error) {
        console.error('❌ Search error:', error);
        showError(error.message);
    }
});

/**
 * Event: Enter key in search input
 */
elements.cityInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        elements.searchBtn.click();
    }
});

/**
 * Event: Refresh button
 */
elements.refreshBtn.addEventListener('click', async () => {
    if (!state.currentCity) {
        showError('No city selected. Please search for a city first.');
        return;
    }

    const { cityName, country, latitude, longitude } = state.currentCity;
    await fetchWeather(latitude, longitude, cityName, country);
});

/**
 * Event: Close suggestions when clicking outside
 */
document.addEventListener('click', (e) => {
    if (
        e.target !== elements.cityInput &&
        e.target !== elements.searchBtn &&
        !elements.searchSuggestions.contains(e.target)
    ) {
        elements.searchSuggestions.classList.remove('show');
    }
});

/**
 * Initialize dashboard
 */
function initDashboard() {
    console.log('🚀 Weather Dashboard initialized');
    showElement(elements.weatherContainer, false);
    showElement(elements.errorMessage, false);
    showElement(elements.loadingSpinner, false);
    showElement(elements.noDataState, true);
}

// Start the application
initDashboard();
