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

        // Pobieramy uprawnienia EOD dla tego usera
        const permResult = await pool.request()
            .input('userId', sql.Int, user.UserID)
            .query(`
                SELECT p.Code, up.CanRead, up.CanEdit, up.CanDelete 
                FROM MCH_EOD_UserPermissions up
                JOIN MCH_EOD_Permissions p ON up.PermissionId = p.PermissionId
                WHERE up.UserId = @userId
            `);

        // Generujemy token sesji (JWT)
        const token = jwt.sign(
            { userId: user.UserID, nick: user.Nick, permissions: permResult.recordset },
            process.env.JWT_SECRET,
            { expiresIn: '8h' }
        );

        res.json({ token, user: { id: user.UserID, name: user.Name, nick: user.Nick } });

    } catch (err) {
        res.status(500).json({ message: 'Błąd serwera', error: err.message });
    }
};