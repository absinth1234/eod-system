import React, { useState } from 'react';
import { Dialog } from 'primereact/dialog';
import { Button } from 'primereact/button';
import { InputText } from 'primereact/inputtext';
import { Dropdown } from 'primereact/dropdown';
import { Message } from 'primereact/message';
import API from '../api';

const CustomerAddDialog = ({ visible, onHide, onSuccess }) => {
    const initialState = {
        nip: '', name: '', shortName: '',
        street: '', streetNo: '', city: '', zip: '',
        bankAccount: '', statusVat: ''
    };
    
    const [cust, setCust] = useState(initialState);
    const [accounts, setAccounts] = useState([]); // Lista kont z MF do Dropdowna
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    // Walidacja sumy kontrolnej NRB (standard 26 cyfr)
    const isValidNRB = (account) => {
        const b = (account || '').replace(/\s/g, '');
        if (b.length !== 26) return false;
        const normalized = b.substring(2) + "2521" + b.substring(0, 2);
        let res = 0;
        for (let i = 0; i < normalized.length; i++) {
            res = (res * 10 + parseInt(normalized[i])) % 97;
        }
        return res === 1;
    };

    const handleNipSearch = async () => {
        const cleanNip = cust.nip.replace(/\D/g, '');
        if (cleanNip.length !== 10) {
            setError("NIP musi mieć dokładnie 10 cyfr.");
            return;
        }

        setLoading(true);
        setError('');
        try {
            // 1. Sprawdzenie czy firma już jest w naszej bazie SQL
            const check = await API.get(`/customers/check/${cleanNip}`);
            if (check.data.exists) {
                setError(`Ten NIP już istnieje w bazie jako: ${check.data.customer.ShortName}`);
                setLoading(false);
                return;
            }

            // 2. Pobranie danych z Ministerstwa Finansów
            const res = await API.get(`/customers/fetch-mf/${cleanNip}`);
            const data = res.data;
            
            // Przygotowanie listy kont dla Dropdowna
            const mfAccounts = (data.accounts || []).map(acc => ({ label: acc, value: acc }));
            setAccounts(mfAccounts);

            // Próba rozbicia adresu MF na pola (Ulica Nr, Kod Miasto)
            const addressParts = data.address ? data.address.split(',') : [];
            const zipCity = addressParts.length > 1 ? addressParts[1].trim().split(' ') : ['', ''];

            setCust(prev => ({
                ...prev,
                nip: cleanNip,
                name: data.name || '',
                shortName: (data.name || '').substring(0, 25).trim(),
                statusVat: data.statusVat || '',
                bankAccount: data.accounts && data.accounts.length > 0 ? data.accounts[0] : '',
                street: addressParts[0] || '',
                zip: zipCity[0] || '',
                city: zipCity.slice(1).join(' ') || ''
            }));
            
        } catch (err) {
            setError("Błąd pobierania danych z MF. Wypełnij pola ręcznie.");
        } finally { setLoading(false); }
    };

    const handleSave = async () => {
        if (!cust.shortName || !cust.nip) return setError("Pola NIP i Nazwa skrócona są wymagane.");
        if (cust.bankAccount && !isValidNRB(cust.bankAccount)) return setError("Niepoprawny numer konta (Suma kontrolna)!");

        try {
            await API.post('/customers/add', cust);
            onSuccess(cust); // Powiadomienie rodzica o sukcesie
            setCust(initialState);
            setAccounts([]);
            onHide();
        } catch (err) {
            setError("Błąd zapisu w bazie danych SQL.");
        }
    };

    return (
        <Dialog 
            header={<div className="flex align-items-center gap-2"><i className="pi pi-building"></i> Dodawanie Kontrahenta</div>} 
            visible={visible} style={{ width: '550px' }} onHide={onHide} modal
            footer={<Button label="ZAPISZ W BAZIE" icon="pi pi-save" onClick={handleSave} className="p-button-success w-full" disabled={loading} />}
        >
            <div className="flex flex-column gap-3 pt-3">
                <div className="flex flex-column gap-1">
                    <label className="font-bold flex align-items-center gap-2">
                        NIP 
                        {cust.statusVat && (
                            cust.statusVat === 'Czynny' ? 
                            <i className="pi pi-check-circle text-green-500" title="Podatnik VAT czynny"></i> : 
                            <i className="pi pi-times-circle text-red-500" title={`Status: ${cust.statusVat}`}></i>
                        )}
                    </label>
                    <div className="p-inputgroup">
                        <InputText value={cust.nip} onChange={e => setCust({...cust, nip: e.target.value})} placeholder="Wpisz NIP i szukaj" />
                        <Button icon="pi pi-search" onClick={handleNipSearch} loading={loading} className="p-button-info" />
                    </div>
                </div>

                {error && <Message severity="error" text={error} className="w-full" />}

                <div className="flex flex-column gap-1">
                    <label className="text-sm">Nazwa pełna (GUS/MF)</label>
                    <InputText value={cust.name} onChange={e => setCust({...cust, name: e.target.value})} />
                </div>

                <div className="flex flex-column gap-1">
                    <label className="text-sm">Nazwa skrócona (unikalny identyfikator)</label>
                    <InputText value={cust.shortName} onChange={e => setCust({...cust, shortName: e.target.value})} />
                </div>

                <div className="grid">
                    <div className="col-9 flex flex-column gap-1">
                        <label className="text-sm">Ulica</label>
                        <InputText value={cust.street} onChange={e => setCust({...cust, street: e.target.value})} />
                    </div>
                    <div className="col-3 flex flex-column gap-1">
                        <label className="text-sm">Nr</label>
                        <InputText value={cust.streetNo} onChange={e => setCust({...cust, streetNo: e.target.value})} />
                    </div>
                </div>

                <div className="grid">
                    <div className="col-4 flex flex-column gap-1">
                        <label className="text-sm">Kod pocztowy</label>
                        <InputText value={cust.zip} onChange={e => setCust({...cust, zip: e.target.value})} />
                    </div>
                    <div className="col-8 flex flex-column gap-1">
                        <label className="text-sm">Miasto</label>
                        <InputText value={cust.city} onChange={e => setCust({...cust, city: e.target.value})} />
                    </div>
                </div>

                <div className="flex flex-column gap-1">
                    <label className="font-bold">Numer Konta (Biała Lista)</label>
                    <Dropdown 
                        value={cust.bankAccount} 
                        options={accounts} 
                        onChange={e => setCust({...cust, bankAccount: e.value})} 
                        editable 
                        placeholder="Wybierz lub wpisz numer konta" 
                        className={cust.bankAccount && !isValidNRB(cust.bankAccount) ? 'p-invalid' : ''} 
                    />
                    {cust.bankAccount && !isValidNRB(cust.bankAccount) && <small className="p-error">Błędna suma kontrolna konta!</small>}
                </div>
            </div>
        </Dialog>
    );
};

export default CustomerAddDialog;