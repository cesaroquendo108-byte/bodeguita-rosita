import { useState, useEffect } from 'react';

/**
 * Estado React persistido en localStorage de forma inmediata.
 * Si la clave no existe, inicializa con `initialValue` (y lo persiste).
 */
export function useLocalStorage(key, initialValue) {
  const [value, setValue] = useState(() => {
    try {
      const stored = window.localStorage.getItem(key);
      if (stored !== null) return JSON.parse(stored);
    } catch (e) {
      console.warn(`localStorage read error for "${key}"`, e);
    }
    return typeof initialValue === 'function' ? initialValue() : initialValue;
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.warn(`localStorage write error for "${key}"`, e);
    }
  }, [key, value]);

  return [value, setValue];
}
