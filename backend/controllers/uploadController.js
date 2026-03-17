const path = require('path');
const fs = require('fs');
const pdf = require('pdf-parse');
const Tesseract = require('tesseract.js');
const { PDFDocument, PDFName, PDFRawStream } = require('pdf-lib');
const { sql, poolPromise } = require('../dbFiles/db');

const cleanString = (str) => {
    if (!str) return 'unknown';
    return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]/g, ''); 
};

const getFirstImageFromPdf = async (pdfBuffer) => {
    try {
        const pdfDoc = await PDFDocument.load(pdfBuffer);
        const pages = pdfDoc.getPages();
        const resources = pages[0].node.Resources();
        if (!resources) return null;
        const xObjects = resources.get(PDFName.of('XObject'));
        if (!xObjects) return null;

        for (const [name, ref] of xObjects.dict.entries()) {
            const xObject = pdfDoc.context.lookup(ref);
            if (xObject instanceof PDFRawStream && xObject.dict.get(PDFName.of('Subtype')) === PDFName.of('Image')) {
                return xObject.contents;
            }
        }
    } catch (e) { console.error("[OCR] Błąd obrazu:", e.message); }
    return null;
};

const extractData = async (filePath, req) => {
    const dataBuffer = fs.readFileSync(filePath);
    let text = "";
    
    try {
        const pdfData = await pdf(dataBuffer);
        text = pdfData.text;
        if (!text || text.trim().length < 50) {
            const img = await getFirstImageFromPdf(dataBuffer);
            if (img) {
                let lastProgress = -1;
                const { data: { text: ocrText } } = await Tesseract.recognize(Buffer.from(img), 'pol+eng', {
                    logger: m => {
                        if (m.status === 'recognizing text' && req.app.get('io')) {
                            const pct = Math.min(Math.round(m.progress * 100), 100);
                            if (pct !== lastProgress) {
                                lastProgress = pct;
                                req.app.get('io').emit('ocr-progress', { progress: pct });
                            }
                        }
                    }
                });
                text = ocrText;
            }
        }
    } catch (err) { console.error(err); }

    const bankAccount = (text.match(/\b(?:\d[ ]*){26}\b/g) || []).map(b => b.replace(/\s/g, ''))[0] || null;
    const nip = (text.match(/\b\d{10}(?!\d)/g) || []).filter(n => !bankAccount || !bankAccount.includes(n))[0] || null;

    // --- POPRAWIONE WYCIĄGANIE NUMERU FAKTURY ---
    let invNr = '';
    const datePattern = /\d{4}-\d{2}-\d{2}|\d{2}\.\d{2}\.\d{4}/; // Wzorzec daty do wykluczenia

    // Sposób A: Słowa kluczowe
    const nrRegex = /(?:Faktura\s*(?:nr|numer)?|FV|Invoice|Nr\.?)\s*[:\s]*([a-zA-Z0-9\/\-\.]{3,})/i;
    const nrMatch = text.match(nrRegex);
    
    if (nrMatch && !datePattern.test(nrMatch[1])) {
        invNr = nrMatch[1].trim().replace(/[.\s]$/, '');
    } else {
        // Sposób B: Szukamy wzorca numeru, który NIE jest datą i NIE jest w linii ze słowem "Data"
        const lines = text.split('\n').slice(0, 15);
        for (let line of lines) {
            // Jeśli linia zawiera słowo "Data" lub "Termin", pomijamy ją w poszukiwaniu numeru
            if (/Data|Termin|Sprzedaży|Wystawienia/i.test(line)) continue;

            const patternMatch = line.match(/\b[A-Z0-9]{1,10}[\/\-][A-Z0-9\/\-]{2,10}\b/i);
            if (patternMatch && !datePattern.test(patternMatch[0])) {
                invNr = patternMatch[0];
                break;
            }
        }
    }

    // Kwoty
    const findAmounts = (input) => (input.match(/\d{1,3}(?:\s\d{3})*(?:[.,]\d{2})/g) || [])
        .map(m => Number(m.replace(/\s/g, '').replace(',', '.')))
        .filter(n => !bankAccount || !bankAccount.includes(n.toString().replace('.', '')))
        .sort((a, b) => b - a);

    const summaryMatch = text.match(/(?:Razem|Suma|Total|brutto|Do zapłaty)[\s\S]{1,200}/i);
    const amounts = summaryMatch ? findAmounts(summaryMatch[0]) : findAmounts(text);
    const brutto = amounts[0] || 0;
    const netto = amounts.find(a => a < brutto && a > (brutto * 0.5)) || (brutto / 1.23);

    const result = { 
        nip, 
        invNr: invNr.toUpperCase(), 
        netto: parseFloat(netto.toFixed(2)), 
        brutto: parseFloat(brutto.toFixed(2)), 
        bankAccount 
    };
    
    console.log(`[WYNIK] NIP: ${result.nip}, NR: ${result.invNr}, BRUTTO: ${result.brutto}`);
    return result;
};

exports.quickUpload = async (req, res) => {
    try {
        const now = new Date();
        const year = now.getFullYear().toString();
        const month = (now.getMonth() + 1).toString().padStart(2, '0') + " " + now.toLocaleString('pl-PL', { month: 'long' });
        const dir = path.join('C:', 'EOD_FILES', year, month, 'TEMP');
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        const tempPath = path.join(dir, `TEMP_${Date.now()}.pdf`);
        fs.renameSync(req.file.path, tempPath);
        const suggestions = await extractData(tempPath, req);
        res.json({ tempPath, suggestions });
    } catch (err) { res.status(500).json({ message: 'Błąd uploadu' }); }
};

exports.viewDocument = async (req, res) => {
    try { res.sendFile(req.query.path); } catch (err) { res.status(404).send('Błąd pliku'); }
};

exports.finalizeDocument = async (req, res) => {
    try {
        const { customerId, invoiceNumber, netValue, vatValue, grossValue, tempPath } = req.body;
        const pool = await poolPromise;
        const custRes = await pool.request().input('cid', sql.Int, customerId).query('SELECT ShortName, Nip FROM Customers WHERE CustomerID = @cid');
        const customer = custRes.recordset[0];
        const newFileName = `${cleanString(customer.Nip)}.${cleanString(customer.ShortName)}.${invoiceNumber.replace(/[\/\\]/g, '.')}.${Date.now()}.pdf`;
        const newPath = path.join(path.dirname(path.dirname(tempPath)), newFileName);
        if (fs.existsSync(tempPath)) fs.renameSync(tempPath, newPath);
        await pool.request()
            .input('typeId', sql.Int, 1100001).input('statusId', sql.Int, 1100000).input('cid', sql.Int, customerId)
            .input('currId', sql.Int, req.user.userId).input('nr', sql.NVarChar, invoiceNumber)
            .input('net', sql.Decimal(18,2), netValue).input('vat', sql.Decimal(18,2), vatValue).input('gross', sql.Decimal(18,2), grossValue)
            .input('path', sql.NVarChar, newPath).input('creator', sql.Int, req.user.userId)
            .query(`INSERT INTO MCH_EOD_Documents (TypeID, StatusID, CustomerID, CurrentUserID, DocNumber, NetValue, VatValue, GrossValue, FilePath, CreatedByID, CreatedDate)
                    VALUES (@typeId, @statusId, @cid, @currId, @nr, @net, @vat, @gross, @path, @creator, GETDATE())`);
        res.json({ message: 'OK' });
    } catch (err) { res.status(500).json({ message: 'Błąd zapisu' }); }
};