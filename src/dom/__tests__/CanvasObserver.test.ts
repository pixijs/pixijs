import { CanvasObserver } from '../CanvasObserver';
import { getWebGLRenderer } from '@test-utils';
import { CanvasSource } from '~/rendering';
import { Ticker } from '~/ticker';

describe('CanvasObserver', () =>
{
    it('removes the fallback ticker listener on destroy', () =>
    {
        const originalRO = globalThis.ResizeObserver;

        delete globalThis.ResizeObserver;

        try
        {
            const source = new CanvasSource({ resource: document.createElement('canvas') });
            const before = Ticker.shared.count;
            const observer = new CanvasObserver({ domElement: document.createElement('div'), source });

            expect(Ticker.shared.count).toBe(before + 1);

            observer.destroy();

            expect(Ticker.shared.count).toBe(before);
            source.destroy();
        }
        finally
        {
            globalThis.ResizeObserver = originalRO;
        }
    });

    it('leaves the DOM element detached for an OffscreenCanvas', () =>
    {
        const source = new CanvasSource({ resource: new OffscreenCanvas(64, 64) });
        const domElement = document.createElement('div');
        const observer = new CanvasObserver({ domElement, source });

        observer.ensureAttached();

        expect(domElement.parentNode).toBeNull();

        observer.destroy();
        source.destroy();
    });

    it('leaves no Ticker.shared listener after a renderer is destroyed', async () =>
    {
        const originalRO = globalThis.ResizeObserver;

        delete globalThis.ResizeObserver;

        try
        {
            const before = Ticker.shared.count;
            const renderer = await getWebGLRenderer();

            expect(Ticker.shared.count).toBe(before + 1);

            renderer.destroy();

            expect(Ticker.shared.count).toBe(before);
        }
        finally
        {
            globalThis.ResizeObserver = originalRO;
        }
    });
});
