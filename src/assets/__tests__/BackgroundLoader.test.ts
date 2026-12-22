import { BackgroundLoader } from '../BackgroundLoader';

import type { Loader } from '../loader/Loader';
import type { ResolvedAsset } from '../types';

describe('BackgroundLoader', () =>
{
    it('should continue loading the queue after a failed asset', async () =>
    {
        const loaded: string[] = [];

        const loader = {
            load: jest.fn(async (assets: ResolvedAsset[]) =>
            {
                const src = assets[0].src as string;

                if (src === 'bad.png')
                {
                    throw new Error('failed to load bad.png');
                }

                loaded.push(src);

                return {};
            }),
        };

        const backgroundLoader = new BackgroundLoader(loader as unknown as Loader);

        backgroundLoader.active = true;

        // Assets are popped from the end of the queue, so 'bad.png' loads first and rejects.
        backgroundLoader.add([{ src: 'good.png' }, { src: 'bad.png' }]);

        // Wait for the queue to drain despite the failure.
        for (let i = 0; i < 50 && loader.load.mock.calls.length < 2; i++)
        {
            await new Promise((resolve) => { setTimeout(resolve, 10); });
        }

        expect(loader.load).toHaveBeenCalledTimes(2);
        expect(loaded).toEqual(['good.png']);

        // The loader should not be stalled: newly added assets still load.
        backgroundLoader.add([{ src: 'later.png' }]);

        for (let i = 0; i < 50 && loaded.length < 2; i++)
        {
            await new Promise((resolve) => { setTimeout(resolve, 10); });
        }

        expect(loaded).toEqual(['good.png', 'later.png']);
    });
});
