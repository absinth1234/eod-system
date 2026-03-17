import React, { useState, useEffect, useRef } from 'react';
import { DataTable } from 'primereact/datatable';
import { Column } from 'primereact/column';
import { Button } from 'primereact/button';
import { Dialog } from 'primereact/dialog';
import { InputText } from 'primereact/inputtext';
import { InputNumber } from 'primereact/inputnumber';
import { Dropdown } from 'primereact/dropdown';
import { Toast } from 'primereact/toast';
import { Message } from 'primereact/message';
import { io } from 'socket.io-client';
import CustomerAddDialog from './CustomerAddDialog';
import API from '../api';

const DocumentList = () => {
    const [docs, setDocs] = useState([]);
    const [customers, setCustomers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [ocrProgress, setOcrProgress] = useState(0);
    
    const [showDescDialog, setShowDescDialog] = useState(false);
    const [showAddCustDialog, setShowAddCustDialog] = useState(false);
    
    const [tempData, setTempData] = useState(null); 
    const [selectedCustomer, setSelectedCustomer] = useState(null);
    const [invNumber, setInvNumber] = useState('');
    const [netValue, setNetValue] = useState(0);
    const [vatValue, setVatValue] = useState(0);
    const [pdfBank, setPdfBank] = useState('');
    const [bankMatch, setBankMatch] = useState(true);
    const [userPermissions, setUserPermissions] = useState([]);

    const toast = useRef(null);
    const fileInputRef = useRef(null);
    const socket = useRef(null);
    const token = localStorage.getItem('eod_token');

    const fetchData = async () => {
        setLoading(true);
        try {
            const [docsRes, custRes] = await Promise.all([API.get('/docs/my-queue'), API.get('/customers')]);
            setDocs(docsRes.data);
            setCustomers(custRes.data);
            
            if (token) {
                const payload = JSON.parse(window.atob(token.split('.')[1]));
                setUserPermissions(payload.permissions || []);
            }
        } catch (err) { toast.current.show({ severity: 'error', summary: 'Błąd danych' }); }
        finally { setLoading(false); }
    };

    useEffect(() => {
        fetchData();
        // Podłączenie do socketów
        socket.current = io("http://192.168.2.233:3200");
        socket.current.on('ocr-progress', (data) => {
            setOcrProgress(Number(data.progress));
        });
        return () => { if (socket.current) socket.current.disconnect(); };
    }, []);

    const canEditBank = userPermissions.some(p => p.Code === 'ADMIN' || p.Code === 'CUST_BANK_EDIT');

    useEffect(() => {
        if (selectedCustomer && pdfBank) {
            const dbBank = (selectedCustomer.MCH_EOD_BankAccount || '').replace(/\D/g, '');
            const currentPdfBank = pdfBank.replace(/\D/g, '');
            setBankMatch(!dbBank || dbBank === currentPdfBank);
        } else {
            setBankMatch(true);
        }
    }, [selectedCustomer, pdfBank]);

    const onFileSelect = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        setUploading(true);
        setOcrProgress(0);
        const formData = new FormData();
        formData.append('file', file);
        try {
            const res = await API.post('/docs/quick-upload', formData);
            const s = res.data.suggestions;
            setTempData(res.data);
            setInvNumber(s.invNr || '');
            setNetValue(s.netto || 0);
            setVatValue(Math.round((s.brutto - s.netto) * 100) / 100);
            setPdfBank(s.bankAccount || '');

            if (s.nip) {
                const cleanPdfNip = s.nip.replace(/\D/g, '');
                const found = customers.find(c => (c.Nip || '').replace(/\D/g, '').includes(cleanPdfNip));
                setSelectedCustomer(found || null);
            }
            setShowDescDialog(true);
        } catch (err) { toast.current.show({ severity: 'error', summary: 'Błąd analizy PDF' }); }
        finally { 
            setUploading(false); 
            setOcrProgress(0);
            e.target.value = null; 
        }
    };

    const handleUpdateBankInDb = async () => {
        try {
            await API.post('/customers/update-bank', {
                customerId: selectedCustomer.CustomerID,
                newAccount: pdfBank
            });
            toast.current.show({ severity: 'success', summary: 'Konto zaktualizowane' });
            await fetchData();
        } catch (err) {
            toast.current.show({ severity: 'error', summary: 'Błąd', detail: err.response?.data?.message });
        }
    };

    const handleSaveDescription = async () => {
        if (!selectedCustomer || !invNumber) return toast.current.show({ severity: 'warn', summary: 'Uzupełnij dane' });
        try {
            await API.post('/docs/finalize-new', {
                tempPath: tempData.tempPath,
                customerId: selectedCustomer.CustomerID,
                invoiceNumber: invNumber,
                netValue, vatValue, grossValue: netValue + vatValue
            });
            setShowDescDialog(false);
            fetchData();
            toast.current.show({ severity: 'success', summary: 'Dokument zapisany' });
        } catch (err) { toast.current.show({ severity: 'error', summary: 'Błąd zapisu' }); }
    };

    return (
        <div className="card shadow-2 p-3 bg-white border-round">
            <Toast ref={toast} />
            <div className="flex justify-content-between align-items-center mb-4">
                <h3 className="m-0 text-primary font-bold uppercase">Obieg Dokumentów WMS</h3>
                
                <div className="flex flex-column gap-2" style={{ width: '300px' }}>
                    <input type="file" ref={fileInputRef} style={{ display: 'none' }} onChange={onFileSelect} accept=".pdf" />
                    <Button 
                        label={uploading ? "PRZETWARZANIE..." : "WGRAJ NOWĄ FAKTURĘ"} 
                        icon={uploading ? "pi pi-spin pi-spinner" : "pi pi-upload"} 
                        className="p-button-success p-button-raised w-full" 
                        onClick={() => fileInputRef.current.click()} 
                        disabled={uploading} 
                    />
                    {uploading && (
                        <div className="w-full mt-1" style={{ display: 'block' }}>
                            <div style={{ height: '10px', width: '100%', backgroundColor: '#e5e7eb', borderRadius: '6px', overflow: 'hidden' }}>
                                <div style={{ height: '100%', width: `${Math.min(ocrProgress, 100)}%`, backgroundColor: '#6366f1', borderRadius: '6px', transition: 'width 0.3s ease' }} />
                            </div>
                            <div className="flex justify-content-between mt-1 px-1">
                                <small className="text-500 italic">Analiza treści...</small>
                                <small className="text-primary font-bold">{ocrProgress}%</small>
                            </div>
                        </div>
                    )}
                </div>
            </div>
            
            <DataTable value={docs} loading={loading} paginator rows={10} className="p-datatable-sm shadow-1">
                <Column field="DocNumber" header="Nr Faktury" sortable />
                <Column field="CustomerName" header="Kontrahent" sortable />
                <Column field="NetValue" header="Netto" body={(r)=>`${Number(r.NetValue).toFixed(2)} PLN`} />
                <Column field="StatusName" header="Status" />
                <Column header="Akcje" body={() => <Button icon="pi pi-pencil" className="p-button-text" />} />
            </DataTable>

            <Dialog header="Weryfikacja danych z dokumentu" visible={showDescDialog} maximized onHide={() => setShowDescDialog(false)}
                    footer={<Button label="ZATWIERDŹ I ZAPISZ" icon="pi pi-check" onClick={handleSaveDescription} className="p-button-lg p-button-success" />}>
                <div className="grid h-full" style={{minHeight: '80vh'}}>
                    <div className="col-12 md:col-8 border-right-1 border-200 bg-gray-100 p-0 overflow-hidden">
                        {tempData && <iframe src={`http://192.168.2.233:3200/api/docs/view-temp?path=${encodeURIComponent(tempData.tempPath)}&token=${token}`} width="100%" height="100%" style={{ border: 'none' }} />}
                    </div>
                    <div className="col-12 md:col-4 p-4 flex flex-column gap-3 bg-white">
                        
                        {!bankMatch && (
                            <div className="flex flex-column gap-2 p-3 border-round bg-red-50 border-1 border-red-200 shadow-1">
                                <Message severity="error" text="NIEZGODNOŚĆ KONTA!" className="w-full justify-content-start" />
                                {canEditBank && (
                                    <Button label="Ustaw konto z PDF jako domyślne" icon="pi pi-save" 
                                            className="p-button-warning p-button-sm w-full mt-2" onClick={handleUpdateBankInDb} />
                                )}
                            </div>
                        )}

                        <label className="font-bold">Dostawca</label>
                        <div className="p-inputgroup">
                            <Dropdown value={selectedCustomer} options={customers} onChange={(e) => setSelectedCustomer(e.value)} 
                                      optionLabel="ShortName" filter placeholder="Wybierz firmę..." className="w-full" />
                            <Button icon="pi pi-plus" className="p-button-info" onClick={() => setShowAddCustDialog(true)} />
                        </div>

                        <div className="flex flex-column gap-2 text-xs font-mono surface-100 p-3 border-round border-left-3 border-primary shadow-1">
                            <div className="flex justify-content-between">
                                <span className="text-500 uppercase">PDF:</span>
                                <span className="font-bold">{pdfBank || '---'}</span>
                            </div>
                            <div className="flex justify-content-between">
                                <span className="text-500 uppercase">BAZA:</span>
                                <span className="font-bold">{selectedCustomer?.MCH_EOD_BankAccount || 'BRAK'}</span>
                            </div>
                        </div>

                        <label className="font-bold">Numer Faktury</label>
                        <InputText value={invNumber} onChange={(e) => setInvNumber(e.target.value)} className="p-inputtext-lg" />

                        <div className="grid">
                            <div className="col-6"><label className="font-bold text-sm">Netto</label>
                                <InputNumber value={netValue} onValueChange={(e) => setNetValue(e.value)} mode="currency" currency="PLN" locale="pl-PL" className="w-full" />
                            </div>
                            <div className="col-6"><label className="font-bold text-sm">VAT</label>
                                <InputNumber value={vatValue} onValueChange={(e) => setVatValue(e.value)} mode="currency" currency="PLN" locale="pl-PL" className="w-full" />
                            </div>
                        </div>
                        
                        <div className="p-3 surface-900 text-white border-round mt-auto shadow-4 border-left-3 border-green-500">
                            <label className="text-400 text-xs font-bold uppercase block mb-1 tracking-widest">DO ZAPŁATY (BRUTTO)</label>
                            <div className="text-4xl font-bold">{(Number(netValue) + Number(vatValue)).toFixed(2)} <span className="text-sm font-normal text-400">PLN</span></div>
                        </div>
                    </div>
                </div>
            </Dialog>

            <CustomerAddDialog 
                visible={showAddCustDialog} 
                onHide={() => setShowAddCustDialog(false)} 
                onSuccess={async () => {
                    await fetchData();
                    toast.current.show({ severity: 'success', summary: 'Baza kontrahentów odświeżona' });
                }} 
            />
        </div>
    );
};

export default DocumentList;