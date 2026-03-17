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
    return async (req, res, next) => {
        // ROOT zawsze ma dostęp - wpuszczamy od razu
        if (req.user.nick === 'root') {
            return next();
        }

        try {
            const pool = await poolPromise;
            const request = pool.request();
            
            request.input('permCode', sql.NVarChar, permissionCode);

            // Trik dla MSSQL: Budujemy bezpieczną klauzulę IN z tablicy req.effectiveUserIds
            const idNames = req.effectiveUserIds.map((id, index) => {
                const paramName = `id${index}`;
                request.input(paramName, sql.Int, id);
                return `@${paramName}`;
            });

            // Pytamy bazę, czy którekolwiek z kont (własne lub zastępowane) ma to uprawnienie
            const result = await request.query(`
                SELECT COUNT(*) as count 
                FROM MCH_EOD_UserPermissions up
                JOIN MCH_EOD_Permissions p ON up.PermissionId = p.PermissionId
                WHERE up.UserId IN (${idNames.join(',')}) 
                  AND p.Code = @permCode
                  AND (up.CanRead = 1 OR up.CanEdit = 1)
            `);

            if (result.recordset[0].count > 0) {
                next();
            } else {
                res.status(403).json({ message: 'Brak wystarczających uprawnień: ' + permissionCode });
            }
        } catch (err) {
            console.error('Błąd weryfikacji uprawnień w locie:', err);
            res.status(500).json({ message: 'Błąd serwera podczas weryfikacji uprawnień.' });
        }
    };
};

module.exports = { verifyToken, checkPermission };