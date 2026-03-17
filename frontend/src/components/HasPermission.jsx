import React from 'react';
import { useAuth } from '../context/AuthContext';

const HasPermission = ({ code, children }) => {
    const { user } = useAuth();

    // Jeśli nie ma zalogowanego użytkownika, nic nie pokazujemy
    if (!user) return null;

    // ROOT ma bezwzględny dostęp do wszystkiego - wpuszczamy od razu
    if (user.nick === 'root') {
        return <>{children}</>;
    }

    // Szukamy, czy w tablicy uprawnień usera znajduje się wymagany kod
    // Zakładamy, że wystarczy prawo do odczytu (CanRead) lub edycji (CanEdit)
    const hasAccess = user.permissions && user.permissions.some(
        (p) => p.Code === code && (p.CanRead === true || p.CanEdit === true)
    );

    // Jeśli ma dostęp, renderujemy to, co jest wewnątrz tagów <HasPermission>
    if (hasAccess) {
        return <>{children}</>;
    }

    // Jeśli nie ma dostępu, zwracamy null (element staje się niewidzialny)
    return null;
};

export default HasPermission;