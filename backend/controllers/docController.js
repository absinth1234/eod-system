// controllers/docController.js
const { sql, poolPromise } = require('../dbFiles/db');

exports.getMyQueue = async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request()
            // req.effectiveUserIds dostaliśmy od "Strażnika" (Middleware)
            .query(`
                SELECT 
                    d.DocID, 
                    d.DocNumber, 
                    c.ShortName as CustomerName, 
                    d.NetValue, 
                    d.GrossValue, 
                    d.CurrencyID,
                    sl.Value as StatusName,
                    d.CreatedAt,
                    u.Name as CurrentHolderName
                FROM MCH_EOD_Documents d
                LEFT JOIN Customers c ON d.CustomerID = c.CustomerID
                LEFT JOIN Dictionaries sl ON d.StatusID = sl.DictionaryID
                LEFT JOIN Users u ON d.CurrentUserID = u.UserID
                WHERE d.CurrentUserID IN (${req.effectiveUserIds.join(',')})
                AND d.IsDeleted = 0
                ORDER BY d.CreatedAt DESC
            `);

        res.json(result.recordset);
    } catch (err) {
        res.status(500).json({ message: 'Błąd pobierania dokumentów', error: err.message });
    }
};