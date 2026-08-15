// lib/useLang.ts
import { useMemo } from 'react';
import translations from './loadLocales';

const useLang = (lang = "en") => {
  const t = useMemo(() => {
    const dict = translations[lang] || {};
    return (key: string) => dict[key] || key;
  }, [lang]);

  return { t };
};

export default useLang;