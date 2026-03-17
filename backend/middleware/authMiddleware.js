const jwt = require('jsonwebtoken');
const { sql, poolPromise } = require('../dbFiles/db');

const verifyToken = async (req, res, next) => {
    // Szukamy tokenu w nagłówku LUB w parametrze URL (dla iframe)
    const token = req.headers['authorization']?.split(' ')[1] || req.query.token;

    if (!token) {
        return res.status(403).json({ message: 'Brak tokenu. Dostęp zabroniony.' });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = decoded;

        const pool = await poolPromise;
        const now = new Date();

        const subResult = await pool.request()
            .input('subUserID', sql.Int, req.user.userId)
            .input('now', sql.DateTime, now)
            .query(`
                SELECT AbsentUserId 
                FROM MCH_EOD_Substitutions 
                WHERE SubstituteUserId = @subUserID 
                AND IsActive = 1 
                AND @now BETWEEN StartDate AND EndDate
            `);

        const effectiveUserIds = [req.user.userId, ...subResult.recordset.map(row => row.AbsentUserId)];
        
        req.effectiveUserIds = effectiveUserIds;
        req.isSubstitutionActive = subResult.recordset.length > 0;

        next();
    } catch (err) {
        return res.status(401).json({ message: 'Nieprawidłowy lub przedawniony token.' });
    }
};

const checkPermission = (permissionCode) => {
    return (req, res, next) => {
        const hasPermission = req.user.permissions.some(p => p.Code === permissionCode && (p.CanRead || p.CanEdit));
        
        if (hasPermission || req.user.nick === 'root') {
            next();
        } else {
            res.status(403).json({ message: 'Brak wystarczających uprawnień: ' + permissionCode });
        }
    };
};

module.exports = { verifyToken, checkPermission };