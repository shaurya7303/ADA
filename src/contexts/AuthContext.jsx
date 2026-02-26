import React, { createContext, useState, useContext, useEffect } from 'react';

const AuthContext = createContext(null);
const API_URL = 'http://localhost:5000/api/auth';

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const verifySession = async () => {
            const token = localStorage.getItem('ada_jwt_token');
            const storedUser = localStorage.getItem('ada_user_data');

            if (token && storedUser) {
                setUser(JSON.parse(storedUser));
            } else {
                localStorage.removeItem('ada_jwt_token');
                localStorage.removeItem('ada_user_data');
            }
            setIsLoading(false);
        };
        verifySession();
    }, []);

    const login = async (email, password) => {
        const response = await fetch(`${API_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Login failed");
        }

        localStorage.setItem('ada_jwt_token', data.token);
        localStorage.setItem('ada_user_data', JSON.stringify(data.user));
        setUser(data.user);
        return data.user;
    };

    const register = async (name, email, password) => {
        const response = await fetch(`${API_URL}/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, email, password })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Registration failed");
        }

        return true;
    };

    const updateProfile = async (newName, newEmail) => {
        const token = localStorage.getItem('ada_jwt_token');
        if (!token) throw new Error("Not authenticated");

        const response = await fetch(`${API_URL}/profile`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ name: newName, email: newEmail })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Failed to update profile");
        }

        localStorage.setItem('ada_jwt_token', data.token);
        localStorage.setItem('ada_user_data', JSON.stringify(data.user));
        setUser(data.user);
        return data.user;
    };

    const logout = () => {
        setUser(null);
        localStorage.removeItem('ada_jwt_token');
        localStorage.removeItem('ada_user_data');
    };

    return (
        <AuthContext.Provider value={{ user, isLoading, login, register, logout, updateProfile }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);
