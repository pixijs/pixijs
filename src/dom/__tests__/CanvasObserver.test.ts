import { CanvasObserver } from '../CanvasObserver';
import { DOMContainer } from '../DOMContainer';
import { getWebGLRenderer } from '@test-utils';
import { CanvasSource } from '~/rendering';
import { Container } from '~/scene';
import { Ticker } from '~/ticker';

describe('CanvasObserver', () =>
{
    it('adds no Ticker.shared listener for a renderer that never renders a DOMContainer', async () =>
    {
        const originalRO = globalThis.ResizeObserver;

        delete globalThis.ResizeObserver;

        try
        {
            const before = Ticker.shared.count;
            const renderer = await getWebGLRenderer();

            renderer.render(new Container());

            expect(Ticker.shared.count).toBe(before);

            renderer.destroy();

            expect(Ticker.shared.count).toBe(before);
        }
        finally
        {
            globalThis.ResizeObserver = originalRO;
        }
    });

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

    it('does not measure a canvas that has no getBoundingClientRect', () =>
    {
        const originalRO = globalThis.ResizeObserver;

        delete globalThis.ResizeObserver;

        const source = { resolution: 1, resource: { width: 100, height: 100 } } as unknown as CanvasSource;
        const before = Ticker.shared.count;
        const observer = new CanvasObserver({ domElement: document.createElement('div'), source });

        try
        {
            expect(() => observer.updateTranslation()).not.toThrow();
            expect(() => observer.ensureAttached()).not.toThrow();
            expect(Ticker.shared.count).toBe(before);
        }
        finally
        {
            observer.destroy();
            globalThis.ResizeObserver = originalRO;
        }
    });

    it('leaves no Ticker.shared listener after a renderer is destroyed', async () =>
    {
        const originalRO = globalThis.ResizeObserver;

        delete globalThis.ResizeObserver;

        const domContainer = new DOMContainer();

        try
        {
            const before = Ticker.shared.count;
            const renderer = await getWebGLRenderer();
            const stage = new Container();

            stage.addChild(domContainer);
            renderer.render(stage);

            expect(Ticker.shared.count).toBe(before + 1);

            renderer.destroy();

            expect(Ticker.shared.count).toBe(before);
        }
        finally
        {
            domContainer.destroy();
            globalThis.ResizeObserver = originalRO;
        }
    });
});
