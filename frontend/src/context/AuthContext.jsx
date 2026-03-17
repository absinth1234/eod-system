import React, { createContext, useState, useEffect, useContext } from 'react';
import { io } from 'socket.io-client';
import API from '../api';

// 1. Inicjalizacja pustego kontekstu
const AuthContext = createContext(null);

// 2. Provider - komponent, który "owinie" naszą aplikację i dostarczy jej dane
export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);

    // Przy starcie aplikacji sprawdzamy, czy w pamięci jest zapisany użytkownik
    useEffect(() => {
        const savedUser = localStorage.getItem('eod_user');
        if (savedUser) {
            setUser(JSON.parse(savedUser));
        }
    }, []);

    // Obsługa Socket.io - ciche odświeżanie uprawnień w tle
    useEffect(() => {
        // Uruchamiamy socketa tylko jak user jest zalogowany
        if (!user || !user.id) return;

        // Bierzemy adres serwera z .env i odcinamy '/api' (bo socket łączy się z głównym portem)
        const baseUrl = import.meta.env.VITE_API_URL 
            ? import.meta.env.VITE_API_URL.replace('/api', '') 
            : 'http://192.168.2.233:3200';
            
        const socket = io(baseUrl);

        socket.on('connect', () => {
            // Mówimy serwerowi: "Zapisz mnie do powiadomień dla mojego ID"
            socket.emit('join_user_room', `user_${user.id}`);
        });

        // Reagujemy na sygnał od Ani (lub innego usera/backendu)
        socket.on('permissions_updated', async () => {
            try {
                // Uderzamy w nasz nowy endpoint
                const response = await API.get('/refresh');
                const { token, user: newUser } = response.data;
                
                // Aktualizujemy "twardy" dysk
                localStorage.setItem('eod_token', token);
                localStorage.setItem('eod_user', JSON.stringify(newUser));
                
                // Aktualizujemy Context Reacta - tu dzieje się magia UI
                setUser(newUser);
            } catch (error) {
                console.error('Błąd podczas cichego odświeżania uprawnień:', error);
            }
        });

        return () => {
            socket.disconnect();
        };
    }, [user?.id]);

    // Funkcja wywoływana po udanym logowaniu
    const login = (userData) => {
        setUser(userData);
    };

    // Funkcja czyszcząca stan przy wylogowaniu
    const logout = () => {
        localStorage.removeItem('eod_token');
        localStorage.removeItem('eod_user');
        localStorage.removeItem('eod_last_activity');
        setUser(null);
    };

    return (
        <AuthContext.Provider value={{ user, login, logout }}>
            {children}
        </AuthContext.Provider>
    );
};

// 3. Własny hook do używania w komponentach
export const useAuth = () => {
    return useContext(AuthContext);
};