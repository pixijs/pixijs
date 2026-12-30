import { useEffect, useState } from 'preact/hooks';
import { t } from '../i18n';

import type { Locale } from '../i18n';

import type { RenderType } from '../types';

interface SnapshotViewProps
{
    locale?: Locale;
    sceneId: string;
    renderer: RenderType;
}

export function SnapshotView({ locale = 'en', sceneId, renderer }: SnapshotViewProps)
{
    const [src, setSrc] = useState<string | null>(null);
    const [error, setError] = useState(false);

    useEffect(() =>
    {
        const url = `/snapshots/${sceneId}-${renderer}.png`;

        setError(false);
        setSrc(url);
    }, [sceneId, renderer]);

    if (error)
    {
        return (
            <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#94a3b8',
                fontSize: '12px',
                fontFamily: 'system-ui, sans-serif',
                padding: '20px',
            }}>
                {t(locale, 'noSnapshotFound')}
            </div>
        );
    }

    return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
            <span style={{
                fontSize: '11px',
                color: '#94a3b8',
                fontFamily: 'system-ui, sans-serif',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
            }}>
                {t(locale, 'snapshot', { renderer })}
            </span>
            {src && (
                <img
                    src={src}
                    alt={t(locale, 'snapshotAlt', { sceneId, renderer })}
                    style={{
                        maxWidth: '100%',
                        height: 'auto',
                        imageRendering: 'pixelated',
                        borderRadius: '4px',
                    }}
                    onError={() => setError(true)}
                />
            )}
        </div>
    );
}
