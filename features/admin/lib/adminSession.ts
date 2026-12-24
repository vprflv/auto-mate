'use client';

import { createContext, useContext } from 'react';

export const AdminUserIdContext = createContext<string | null>(null);

export function useAdminUserId() {
    const userId = useContext(AdminUserIdContext);
    if (!userId) throw new Error('Для этой страницы нужна сессия администратора.');
    return userId;
}
