import React, { useState, useEffect, useRef } from 'react';
import Login from './Login';
import DocumentList from './components/DocumentList';
import { Button } from 'primereact/button';
import { Tag } from 'primereact/tag';

function App() {
  const [user, setUser] = useState(null);
  const [timeLeft, setTimeLeft] = useState(30 * 60); // 30 minut w sekundach
  const timerRef = useRef(null);

  useEffect(() => {
    const savedUser = localStorage.getItem('eod_user');
    if (savedUser) {
      setUser(JSON.parse(savedUser));
    }
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('eod_token');
    localStorage.removeItem('eod_user');
    setUser(null);
    clearInterval(timerRef.current);
  };

  // Logika licznika i resetowania
  useEffect(() => {
    if (!user) return;

    // Funkcja resetująca czas do pełnych 30 minut
    const resetInactivity = () => {
      setTimeLeft(30 * 60);
    };

    // Nasłuchiwanie aktywności usera
    const events = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart'];
    events.forEach(event => document.addEventListener(event, resetInactivity));

    // Interwał odliczający co sekundę
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          handleLogout();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      events.forEach(event => document.removeEventListener(event, resetInactivity));
      clearInterval(timerRef.current);
    };
  }, [user]);

  // Formatowanie sekund na MM:SS
  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  if (!user) {
    return <Login onLoginSuccess={(userData) => setUser(userData)} />;
  }

  return (
    <div className="p-4" style={{ backgroundColor: '#f8f9fa', minHeight: '100vh' }}>
      {/* NAGŁÓWEK */}
      <div className="flex justify-content-between align-items-center mb-4 p-3 shadow-1 bg-white border-round">
        <h2 className="m-0 text-primary">MCH EOD - System Obiegu</h2>
        
        <div className="flex align-items-center gap-4">
            {/* WIZUALNY LICZNIK SESJI */}
            <div className="flex align-items-center gap-2">
                <span className="text-600 text-sm">Sesja wygasa za:</span>
                <Tag 
                    value={formatTime(timeLeft)} 
                    severity={timeLeft < 300 ? 'danger' : 'info'} // Czerwony poniżej 5 minut
                    className={timeLeft < 60 ? 'animate-pulse' : ''} // Możesz dodać mruganie w CSS
                    style={{ fontSize: '1.1rem', width: '70px' }}
                />
            </div>

            <div className="flex align-items-center gap-3 border-left-1 pl-3 border-300">
                <span className="font-bold text-700">{user.name}</span>
                <Button icon="pi pi-power-off" onClick={handleLogout} className="p-button-rounded p-button-danger p-button-text" />
            </div>
        </div>
      </div>

      <div className="grid">
          <div className="col-12">
              <DocumentList />
          </div>
      </div>
    </div>
  );
}

export default App;