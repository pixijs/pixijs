import { setTimeout } from 'timers/promises';
import { Assets } from '../Assets';

import type { LoaderParser } from '../loader/parsers/LoaderParser';

function getBackgroundLoader(): { active: boolean }
{
    return (Assets as any)._backgroundLoader;
}

describe('Assets background loader pausing', () =>
{
    let gates: Record<string, { resolve: () => void; reject: (e: Error) => void }>;

    const parser = {
        id: 'gated',
        test: (url: string) => url.endsWith('.gated'),
        load: (url: string) => new Promise<string>((resolve, reject) =>
        {
            gates[url.split('/').pop()] = { resolve: () => resolve(url), reject };
        }),
    } as unknown as LoaderParser;

    beforeEach(() =>
    {
        gates = {};
        Assets.reset();
        Assets.loader.parsers.push(parser);
    });

    afterEach(() =>
    {
        Assets.loader.parsers.splice(Assets.loader.parsers.indexOf(parser), 1);
    });

    it('resumes the background loader after a failed load', async () =>
    {
        await Assets.init();

        const promise = Assets.load('a.gated');

        await setTimeout(0);
        expect(getBackgroundLoader().active).toBe(false);

        gates['a.gated'].reject(new Error('boom'));
        await expect(promise).rejects.toThrow();

        expect(getBackgroundLoader().active).toBe(true);
    });

    it('keeps the background loader paused until every concurrent load has finished', async () =>
    {
        await Assets.init();

        const first = Assets.load('a.gated');
        const second = Assets.load('b.gated');

        await setTimeout(0);
        expect(getBackgroundLoader().active).toBe(false);

        gates['a.gated'].resolve();
        await first;

        // 'b.gated' is still loading
        expect(getBackgroundLoader().active).toBe(false);

        gates['b.gated'].resolve();
        await second;

        expect(getBackgroundLoader().active).toBe(true);
    });

    it('still runs background loads queued after a failed load', async () =>
    {
        await Assets.init();

        const promise = Assets.load('a.gated');

        await setTimeout(0);
        gates['a.gated'].reject(new Error('boom'));
        await expect(promise).rejects.toThrow();

        void Assets.backgroundLoad('b.gated');
        await setTimeout(0);

        expect(gates['b.gated']).toBeDefined();
        gates['b.gated'].resolve();
    });
});
