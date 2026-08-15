// lib/translations.ts
const locales = importAllLocales();

function importAllLocales() {
  const context = (require as any).context('./locales', false, /\.json$/);
  const result: Record<string, Record<string, string>> = {};

  context.keys().forEach((key: string) => {
    const lang = key.replace('./', '').replace('.json', '');
    result[lang] = context(key);
  });

  return result;
}

export default locales;