import { createContext } from 'preact';
import { useContext, useEffect, useMemo, useState } from 'preact/hooks';
import { getInitialLocale, storeLocale, t as translate } from './i18n';

import type { ComponentChildren } from 'preact';
import type { Locale, MessageKey } from './i18n';

interface LocaleContextValue
{
    locale: Locale;
    setLocale: (locale: Locale) => void;
    t: (key: MessageKey, params?: Record<string, string>) => string;
}

const LocaleContext = createContext<LocaleContextValue>({
    locale: 'en',
    setLocale: () => undefined,
    t: (key, params) => translate('en', key, params),
});

export function LocaleProvider({ children }: { children: ComponentChildren })
{
    const [locale, setLocale] = useState<Locale>(getInitialLocale);

    useEffect(() =>
    {
        document.documentElement.lang = locale;
        storeLocale(locale);
    }, [locale]);

    const value = useMemo<LocaleContextValue>(() => ({
        locale,
        setLocale,
        t: (key, params) => translate(locale, key, params),
    }), [locale]);

    return (
        <LocaleContext.Provider value={value}>
            {children}
        </LocaleContext.Provider>
    );
}

export function useLocale(): LocaleContextValue
{
    return useContext(LocaleContext);
}
