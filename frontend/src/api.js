// src/api.js
import axios from 'axios';

const API = axios.create({
    baseURL: 'http://192.168.2.233:3200/api' // Adres Twojego serwera Node.js
});

// Automatyczne dodawanie tokenu do każdego zapytania
API.interceptors.request.use((config) => {
    const token = localStorage.getItem('eod_token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

export default API;