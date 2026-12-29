import { Cache } from '../Cache';

import type { CacheParser } from '../CacheParser';

const testParser = {
    test: (asset: string) => typeof asset === 'string',
    getCacheableAssets: (keys: string[], asset: string) =>
    {
        const out: Record<string, string> = {};

        keys.forEach((key) =>
        {
            out[key] = `${asset}-${key}`;
        });

        return out;
    }
} as CacheParser<string>;

describe('Cache', () =>
{
    beforeEach(() =>
    {
        Cache.reset();
        (Cache as any)['_parsers'] = [];
    });

    it('should process a custom parsers correctly', () =>
    {
        Cache['_parsers'].push(testParser);

        Cache.set('test', 'hello');

        const out = Cache.get('test');

        expect(out).toBe('hello-test');
    });

    it('should process multiple keys with a custom parser correctly', () =>
    {
        Cache['_parsers'].push(testParser);

        Cache.set(['test', 'chicken'], 'hello');

        const out = Cache.get('test');

        expect(out).toBe('hello-test');

        const chicken = Cache.get('chicken');

        expect(chicken).toBe('hello-chicken');
    });

    it('should remove keys with a custom parsers correctly', () =>
    {
        Cache['_parsers'].push(testParser);

        Cache.set('test', 'hello');

        Cache.remove('test');

        const out = Cache.get('test');

        expect(out).toBe(undefined);
    });

    it('should remove multiple keys with a custom parser correctly', () =>
    {
        Cache['_parsers'].push(testParser);

        Cache.set(['test', 'chicken'], 'hello');

        Cache.remove('test');

        const out = Cache.get('test');

        expect(out).toBe(undefined);

        const chicken = Cache.get('chicken');

        expect(chicken).toBe(undefined);
    });

    it('keeps an alias reassigned to another asset when removing the first asset', () =>
    {
        Cache.set(['day.png', 'background'], 'day');
        Cache.set(['night.png', 'background'], 'night');

        Cache.remove('day.png');

        expect(Cache.has('day.png')).toBe(false);
        expect(Cache.get('background')).toBe('night');

        Cache.remove('background');
        expect(Cache.has('night.png')).toBe(false);
    });

    it('keeps a shared frame name when removing the older spritesheet', () =>
    {
        Cache.parsers.push({
            test: () => true,
            getCacheableAssets: ([key], sheet) => ({ [key]: sheet, ...sheet })
        });

        Cache.set('first', { idle: 1, run: 2 });
        Cache.set('second', { idle: 3 });

        Cache.remove('first');

        expect(Cache.has('run')).toBe(false);
        expect(Cache.get('idle')).toBe(3);

        Cache.remove('second');
        expect(Cache.has('idle')).toBe(false);
    });
});
