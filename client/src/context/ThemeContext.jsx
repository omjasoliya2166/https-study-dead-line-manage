import React, { createContext, useContext, useEffect, useState } from 'react';
const ThemeContext = createContext(undefined);
export const ThemeProvider = ({ children }) => {
    const [theme, setThemeState] = useState(() => {
        try {
            const saved = localStorage.getItem('studysync_theme');
            if (saved === 'light' || saved === 'dark' || saved === 'system') {
                return saved;
            }
        }
        catch { }
        return 'dark';
    });
    const [isDark, setIsDark] = useState(() => {
        if (theme === 'dark')
            return true;
        if (theme === 'light')
            return false;
        return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
    });
    useEffect(() => {
        const root = document.documentElement;
        try {
            localStorage.setItem('studysync_theme', theme);
        }
        catch { }
        const applyTheme = () => {
            let activeIsDark = false;
            if (theme === 'dark') {
                activeIsDark = true;
            }
            else if (theme === 'light') {
                activeIsDark = false;
            }
            else {
                activeIsDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
            }
            setIsDark(activeIsDark);
            if (activeIsDark) {
                root.classList.add('dark');
                root.classList.remove('light');
                root.style.colorScheme = 'dark';
                root.setAttribute('data-theme', 'dark');
            }
            else {
                root.classList.remove('dark');
                root.classList.add('light');
                root.style.colorScheme = 'light';
                root.setAttribute('data-theme', 'light');
            }
        };
        applyTheme();
        if (theme === 'system') {
            const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
            const handleChange = () => applyTheme();
            mediaQuery.addEventListener('change', handleChange);
            return () => mediaQuery.removeEventListener('change', handleChange);
        }
    }, [theme]);
    const toggleTheme = () => {
        setThemeState(prev => {
            const nextTheme = prev === 'dark' ? 'light' : 'dark';
            return nextTheme;
        });
    };
    const setTheme = (newTheme) => {
        setThemeState(newTheme);
    };
    return (<ThemeContext.Provider value={{ theme, isDark, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>);
};
export const useTheme = () => {
    const context = useContext(ThemeContext);
    if (!context) {
        throw new Error('useTheme must be used within a ThemeProvider');
    }
    return context;
};
