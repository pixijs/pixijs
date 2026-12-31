export type Locale = 'en' | 'id';

const MESSAGES = {
    en: {
        tabPlayground: 'Playground',
        tabExamples: 'Examples',
        tabVisualTests: 'Visual Tests',
        searchScenes: 'Search scenes...',
        noScenesFound: 'No scenes found',
        noSceneSelected: 'No scene selected',
        togglePanel: 'Toggle panel',
        viewSingle: 'Single view',
        viewSideBySide: 'Side by side',
        viewDiff: 'Diff view',
        diff: 'Diff',
        snapshot: 'Snapshot ({renderer})',
        snapshotAlt: '{sceneId} {renderer} snapshot',
        noSnapshotFound: 'No snapshot found',
        loading: 'Loading...',
        compiling: 'Compiling...',
        ready: 'Ready',
        buildError: 'Build Error',
        language: 'Language',
    },
    id: {
        tabPlayground: 'Playground',
        tabExamples: 'Contoh',
        tabVisualTests: 'Uji Visual',
        searchScenes: 'Cari scene...',
        noScenesFound: 'Tidak ada scene ditemukan',
        noSceneSelected: 'Belum ada scene dipilih',
        togglePanel: 'Buka/tutup panel',
        viewSingle: 'Satu tampilan',
        viewSideBySide: 'Berdampingan',
        viewDiff: 'Tampilan selisih',
        diff: 'Selisih',
        snapshot: 'Cuplikan ({renderer})',
        snapshotAlt: 'cuplikan {sceneId} {renderer}',
        noSnapshotFound: 'Cuplikan tidak ditemukan',
        loading: 'Memuat...',
        compiling: 'Mengompilasi...',
        ready: 'Siap',
        buildError: 'Build gagal',
        language: 'Bahasa',
    },
} as const;

export type MessageKey = keyof typeof MESSAGES.en;

const STORAGE_KEY = 'pixijs-playground-locale';

export function getInitialLocale(): Locale
{
    try
    {
        const stored = localStorage.getItem(STORAGE_KEY);

        if (stored === 'en' || stored === 'id') return stored;
    }
    catch
    {
        // Storage can be unavailable (privacy mode, blocked cookies).
        // Fall through to browser language detection.
    }

    return navigator.language.toLowerCase().startsWith('id') ? 'id' : 'en';
}

export function storeLocale(locale: Locale): void
{
    try
    {
        localStorage.setItem(STORAGE_KEY, locale);
    }
    catch
    {
        // Ignore: the toggle still works for this session.
    }
}

export function t(locale: Locale, key: MessageKey, params?: Record<string, string>): string
{
    let text: string = MESSAGES[locale][key];

    if (params)
    {
        for (const [name, value] of Object.entries(params))
        {
            text = text.replace(`{${name}}`, value);
        }
    }

    return text;
}
