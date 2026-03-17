import React, { useState } from 'react';
import { Card } from 'primereact/card';
import { InputText } from 'primereact/inputtext';
import { Password } from 'primereact/password';
import { Button } from 'primereact/button';
import { Message } from 'primereact/message';
import API from './api'; // to nasz plik axiosa, który stworzyliśmy wcześniej

const Login = ({ onLoginSuccess }) => {
    const [login, setLogin] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleLogin = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            const response = await API.post('/login', { login, password });
            
            // Zapisujemy token w pamięci przeglądarki
            localStorage.setItem('eod_token', response.data.token);
            localStorage.setItem('eod_user', JSON.stringify(response.data.user));
            
            // Informujemy aplikację, że logowanie się udało
            onLoginSuccess(response.data.user);
        } catch (err) {
            setError(err.response?.data?.message || 'Błąd połączenia z serwerem');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="flex align-items-center justify-content-center" style={{ height: '100vh', backgroundColor: '#f4f4f4' }}>
            <Card title="MCH EOD - Logowanie" style={{ width: '100%', maxWidth: '400px' }}>
                <form onSubmit={handleLogin} className="flex flex-column gap-3">
                    
                    <div className="flex flex-column gap-2">
                        <label htmlFor="login">Login (Nick)</label>
                        <InputText id="login" value={login} onChange={(e) => setLogin(e.target.value)} required />
                    </div>

                    <div className="flex flex-column gap-2">
                        <label htmlFor="password">Hasło</label>
                        <Password id="password" value={password} onChange={(e) => setPassword(e.target.value)} 
                                  feedback={false} toggleMask required />
                    </div>

                    {error && <Message severity="error" text={error} />}

                    <Button label="Zaloguj się" icon="pi pi-sign-in" loading={loading} type="submit" className="mt-2" />
                </form>
            </Card>
        </div>
    );
};

export default Login;