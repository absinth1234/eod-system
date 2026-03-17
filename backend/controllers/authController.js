// controllers/authController.js
const { sql, poolPromise } = require('../dbFiles/db');
const jwt = require('jsonwebtoken');

exports.login = async (req, res) => {
    const { login, password } = req.body;

    try {
        const pool = await poolPromise;
        // Szukamy usera w Twojej istniejącej tabeli Users
        const result = await pool.request()
            .input('login', sql.NVarChar, login)
            .input('password', sql.NVarChar, password)
            .query('SELECT UserID, Nick, Name, IsActive FROM Users WHERE Nick = @login AND Password = @password');

        const user = result.recordset[0];

        if (!user) {
            return res.status(401).json({ message: 'Błędny login lub hasło' });
        }

        if (!user.IsActive) {
            return res.status(401).json({ message: 'Konto jest nieaktywne' });
        }

        // Pobieramy uprawnienia efektywne (własne + z aktywnych zastępstw)
        const permResult = await pool.request()
            .input('userId', sql.Int, user.UserID)
            .query(`
                SELECT 
                    p.Code, 
                    CAST(MAX(CAST(up.CanRead AS INT)) AS BIT) AS CanRead, 
                    CAST(MAX(CAST(up.CanEdit AS INT)) AS BIT) AS CanEdit, 
                    CAST(MAX(CAST(up.CanDelete AS INT)) AS BIT) AS CanDelete
                FROM MCH_EOD_UserPermissions up
                JOIN MCH_EOD_Permissions p ON up.PermissionId = p.PermissionId
                WHERE up.UserId = @userId
                   OR up.UserId IN (
                       SELECT AbsentUserID 
                       FROM MCH_EOD_Substitutions 
                       WHERE SubstituteUserID = @userId 
                         AND IsActive = 1 
                         AND GETDATE() BETWEEN StartDate AND EndDate
                   )
                GROUP BY p.Code
            `);

        // Generujemy token sesji (JWT)
        const token = jwt.sign(
            { userId: user.UserID, nick: user.Nick, permissions: permResult.recordset },
            process.env.JWT_SECRET,
            { expiresIn: '8h' }
        );

        res.json({ token, user: { id: user.UserID, name: user.Name, nick: user.Nick, permissions: permResult.recordset } });

    } catch (err) {
        console.error('Błąd logowania:', err);
        res.status(500).json({ message: 'Błąd serwera', error: err.message });
    }
};

// Nowa funkcja do odświeżania uprawnień (wywoływana m.in. z inicjatywy socket.io)
exports.refreshToken = async (req, res) => {
    try {
        // ID usera bierzemy z obecnego, prawidłowego tokena (zdekodowanego przez authMiddleware)
        const userId = req.user.userId; 
        const pool = await poolPromise;

        // Weryfikujemy, czy user nadal istnieje i jest aktywny
        const userResult = await pool.request()
            .input('userId', sql.Int, userId)
            .query('SELECT UserID, Nick, Name, IsActive FROM Users WHERE UserID = @userId');

        const user = userResult.recordset[0];

        if (!user || !user.IsActive) {
            return res.status(401).json({ message: 'Konto nieaktywne lub usunięte' });
        }

        // Ponownie przeliczamy uprawnienia (baza danych uwzględni nowe lub zakończone zastępstwa)
        const permResult = await pool.request()
            .input('userId', sql.Int, userId)
            .query(`
                SELECT 
                    p.Code, 
                    CAST(MAX(CAST(up.CanRead AS INT)) AS BIT) AS CanRead, 
                    CAST(MAX(CAST(up.CanEdit AS INT)) AS BIT) AS CanEdit, 
                    CAST(MAX(CAST(up.CanDelete AS INT)) AS BIT) AS CanDelete
                FROM MCH_EOD_UserPermissions up
                JOIN MCH_EOD_Permissions p ON up.PermissionId = p.PermissionId
                WHERE up.UserId = @userId
                   OR up.UserId IN (
                       SELECT AbsentUserID 
                       FROM MCH_EOD_Substitutions 
                       WHERE SubstituteUserID = @userId 
                         AND IsActive = 1 
                         AND GETDATE() BETWEEN StartDate AND EndDate
                   )
                GROUP BY p.Code
            `);

        // Wystawiamy świeży token z nowymi uprawnieniami
        const token = jwt.sign(
            { userId: user.UserID, nick: user.Nick, permissions: permResult.recordset },
            process.env.JWT_SECRET,
            { expiresIn: '8h' }
        );

        // Zwracamy paczkę do zaktualizowania Contextu na froncie
        res.json({ token, user: { id: user.UserID, name: user.Name, nick: user.Nick, permissions: permResult.recordset } });

    } catch (err) {
        console.error('Błąd odświeżania tokenu:', err);
        res.status(500).json({ message: 'Błąd serwera', error: err.message });
    }
};