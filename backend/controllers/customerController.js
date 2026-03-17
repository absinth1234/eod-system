const { sql, poolPromise } = require('../dbFiles/db');
const axios = require('axios');

// 1. Pobieranie danych z MF (Biała Lista) + LOGI W KONSOLI
exports.fetchNipData = async (req, res) => {
    const { nip } = req.params;
    const date = new Date().toISOString().split('T')[0];
    const url = `https://wl-api.mf.gov.pl/api/search/nip/${nip}?date=${date}`;

    console.log(`\n--- [API MF] START ZAPYTANIA ---`);
    console.log(`[REQ] NIP: ${nip}`);
    console.log(`[REQ] URL: ${url}`);

    try {
        const response = await axios.get(url, { timeout: 5000 });
        console.log(`[RES] Status: ${response.status}`);

        if (response.data.result && response.data.result.subject) {
            const s = response.data.result.subject;
            console.log(`[RES] Nazwa: ${s.name}`);
            console.log(`[RES] Status VAT: ${s.statusVat}`);
            console.log(`[RES] Liczba kont: ${s.accountNumbers ? s.accountNumbers.length : 0}`);
            
            res.json({
                name: s.name,
                nip: s.nip,
                statusVat: s.statusVat, // Czynny / Zwolniony / Niezarejestrowany
                address: s.workingAddress || s.residenceAddress,
                accounts: s.accountNumbers || [] 
            });
        } else {
            console.log(`[RES] Brak podmiotu w bazie MF dla NIP: ${nip}`);
            res.status(404).json({ message: 'Nie znaleziono NIP w bazie MF' });
        }
    } catch (err) {
        console.error(`[ERR] Błąd komunikacji z MF:`, err.message);
        res.status(500).json({ message: 'Błąd połączenia z API MF' });
    }
};

// 2. Sprawdzanie czy NIP już istnieje w lokalnej bazie SQL
exports.checkNipExists = async (req, res) => {
    const { nip } = req.params;
    try {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('nip', sql.NVarChar, nip)
            .query("SELECT ShortName FROM Customers WHERE Nip = @nip");
        
        res.json({ exists: result.recordset.length > 0, customer: result.recordset[0] });
    } catch (err) {
        res.status(500).json({ message: 'Błąd bazy danych' });
    }
};

// 3. Dodawanie kontrahenta (Adresy, Konto, IsForWMS)
exports.addCustomer = async (req, res) => {
    const { name, shortName, nip, street, streetNo, city, zip, bankAccount } = req.body;
    try {
        const pool = await poolPromise;
        await pool.request()
            .input('name', sql.NVarChar, name)
            .input('short', sql.NVarChar, shortName)
            .input('nip', sql.NVarChar, nip)
            .input('street', sql.NVarChar, street)
            .input('no', sql.NVarChar, streetNo)
            .input('city', sql.NVarChar, city)
            .input('zip', sql.NVarChar, zip)
            .input('bank', sql.NVarChar, bankAccount.replace(/\s/g, ''))
            .input('created', sql.Int, req.user.userId)
            .query(`
                INSERT INTO Customers (
                    Name, ShortName, Nip, AdStreet, AdStreetNo, AdCity, AdZip, 
                    MCH_EOD_BankAccount, CreatedByID, CreatedDate, IsForWMS, SecGroupID
                ) 
                VALUES (
                    @name, @short, @nip, @street, @no, @city, @zip, 
                    @bank, @created, GETDATE(), 1, 1
                )
            `);
        res.json({ success: true });
    } catch (err) {
        console.error("Błąd addCustomer:", err.message);
        res.status(500).json({ message: 'Błąd zapisu w bazie danych' });
    }
};

// 4. Aktualizacja konta bankowego z weryfikacją uprawnień
exports.updateBankAccount = async (req, res) => {
    const { customerId, newAccount } = req.body;
    
    // Sprawdzenie uprawnień: ADMIN lub kod uprawnienia 'CUST_BANK_EDIT'
    const hasPermission = req.user.permissions.some(p => p.Code === 'ADMIN' || p.Code === 'CUST_BANK_EDIT');
    if (!hasPermission) {
        return res.status(403).json({ message: 'Brak uprawnień do zmiany numeru konta!' });
    }

    try {
        const pool = await poolPromise;
        await pool.request()
            .input('cid', sql.Int, customerId)
            .input('bank', sql.NVarChar, newAccount.replace(/\s/g, ''))
            .query("UPDATE Customers SET MCH_EOD_BankAccount = @bank WHERE CustomerID = @cid");
        
        res.json({ success: true, message: 'Konto zaktualizowane.' });
    } catch (err) {
        res.status(500).json({ message: 'Błąd bazy danych' });
    }
};

// 5. Pobieranie listy (Ograniczone do IsForWMS = 1)
exports.getCustomers = async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request()
            .query(`
                SELECT CustomerID, ShortName, Nip, MCH_EOD_BankAccount 
                FROM Customers 
                WHERE ISNULL(isBlockedForOrders, 0) <> 1 
                AND IsForWMS = 1 
                ORDER BY ShortName
            `);
        res.json(result.recordset);
    } catch (err) {
        res.status(500).json({ message: 'Błąd pobierania listy' });
    }
};