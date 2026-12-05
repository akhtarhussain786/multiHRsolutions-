import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, getStoredToken, setStoredToken } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [activeCompanyId, setActiveCompanyId] = useState(
    () => localStorage.getItem('hr_active_company_id') || ''
  );
  const [loading, setLoading] = useState(true);

  const loadCompanies = useCallback(async () => {
    const data = await apiRequest('/companies');
    const list = data.companies || [];
    setCompanies(list);
    setActiveCompanyId((prev) => {
      const stillValid = list.some((c) => c._id === prev);
      const nextId = stillValid ? prev : list[0]?._id || '';
      if (nextId) localStorage.setItem('hr_active_company_id', nextId);
      return nextId;
    });
    return list;
  }, []);

  const bootstrap = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const me = await apiRequest('/auth/me');
      setUser(me.user);
      await loadCompanies();
    } catch {
      setStoredToken('');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [loadCompanies]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  const login = async (identifier, password) => {
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: { identifier, password },
    });
    setStoredToken(data.token);
    setUser(data.user);
    await loadCompanies();
    return data.user;
  };

  const logout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setStoredToken('');
    setUser(null);
    setCompanies([]);
  };

  const selectCompany = (companyId) => {
    setActiveCompanyId(companyId);
    localStorage.setItem('hr_active_company_id', companyId);
  };

  const activeCompany = companies.find((c) => c._id === activeCompanyId) || companies[0] || null;

  return (
    <AuthContext.Provider
      value={{
        user,
        companies,
        activeCompany,
        activeCompanyId: activeCompany?._id || '',
        loading,
        login,
        logout,
        selectCompany,
        refreshCompanies: loadCompanies,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
