import axios from 'axios';

// Używamy zmiennej z .env, a w razie jej braku - wartości domyślnej
const API = axios.create({
    baseURL: import.meta.env.VITE_API_URL || 'http://192.168.2.233:3200/api'
});

// 1. Przechwytywacz zapytań (dodaje token do nagłówka)
API.interceptors.request.use((config) => {
    const token = localStorage.getItem('eod_token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

// 2. Przechwytywacz odpowiedzi (reaguje na wygaśnięcie sesji po stronie serwera)
API.interceptors.response.use(
    (response) => response, // Przepuszczamy prawidłowe odpowiedzi (2xx)
    (error) => {
        // Jeśli serwer zgłasza brak autoryzacji (np. token wygasł po 8h lub jest niepoprawny)
        if (error.response && error.response.status === 401) {
            localStorage.removeItem('eod_token');
            localStorage.removeItem('eod_user');
            // Wymuszamy przeładowanie i powrót do logowania
            window.location.href = '/';
        }
        return Promise.reject(error);
    }
);

export default API;