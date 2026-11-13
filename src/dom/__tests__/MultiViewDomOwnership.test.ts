import { DOMContainer } from '../DOMContainer';
import '../init';
import { getApp, getWebGLRenderer } from '@test-utils';
import { Container } from '~/scene';

const attachedCanvases: HTMLCanvasElement[] = [];

function attachedCanvas(width = 128, height = 128): HTMLCanvasElement
{
    const canvas = document.createElement('canvas');

    canvas.width = width;
    canvas.height = height;
    document.body.appendChild(canvas);
    attachedCanvases.push(canvas);

    return canvas;
}

afterEach(() =>
{
    attachedCanvases.forEach((canvas) => canvas.remove());
    attachedCanvases.length = 0;
});

function watchDom(): MutationObserver
{
    const observer = new MutationObserver(() => null);

    observer.observe(document.body, { childList: true, subtree: true });

    return observer;
}

describe('DOMPipe multiView ownership', () =>
{
    it('keeps a focused input in place when one stage renders to two views', async () =>
    {
        const app = await getApp({ multiView: true, width: 128, height: 128, autoStart: false });

        document.body.appendChild(app.canvas);
        attachedCanvases.push(app.canvas);
        app.addView({ canvas: attachedCanvas(), stage: app.stage });

        const input = document.createElement('input');

        app.stage.addChild(new DOMContainer({ element: input }));
        app.render();
        input.focus();

        const mutations = watchDom();

        app.render();
        app.render();

        expect(mutations.takeRecords()).toHaveLength(0);
        expect(input.parentNode).toBe(app.domContainerRoot);
        expect(document.activeElement).toBe(input);

        mutations.disconnect();
        app.destroy(true, true);
    });

    it('keeps an element on the main overlay when a registered minimap renders the same world', async () =>
    {
        const renderer = await getWebGLRenderer({ multiView: true, width: 128, height: 128 });

        document.body.appendChild(renderer.canvas as HTMLCanvasElement);
        attachedCanvases.push(renderer.canvas as HTMLCanvasElement);

        const minimap = attachedCanvas();

        renderer.addView({ canvas: minimap });

        const world = new Container();
        const element = document.createElement('div');

        world.addChild(new DOMContainer({ element }));

        for (let i = 0; i < 2; i++)
        {
            renderer.render({ container: world });
            renderer.render({ container: world, target: minimap });
        }

        expect(element.parentNode).toBe(renderer.renderPipes.dom['_domElement']);

        renderer.destroy();
    });

    it('gives a shared element to the main canvas even when an added canvas renders it first', async () =>
    {
        const renderer = await getWebGLRenderer({ multiView: true, width: 128, height: 128 });

        document.body.appendChild(renderer.canvas as HTMLCanvasElement);
        attachedCanvases.push(renderer.canvas as HTMLCanvasElement);

        const minimap = renderer.addView({ canvas: attachedCanvas() });
        const world = new Container();
        const element = document.createElement('div');

        world.addChild(new DOMContainer({ element }));

        renderer.render({ container: world, target: minimap.canvas });
        renderer.render({ container: world });
        renderer.render({ container: world, target: minimap.canvas });

        expect(element.parentNode).toBe(renderer.renderPipes.dom['_domElement']);

        renderer.destroy();
    });

    it('moves an element out of a paused view\'s overlay when its container moves to another view', async () =>
    {
        const app = await getApp({ multiView: true, width: 128, height: 128, autoStart: false });

        document.body.appendChild(app.canvas);
        attachedCanvases.push(app.canvas);

        const panel = app.addView({ canvas: attachedCanvas() });
        const element = document.createElement('div');
        const dom = new DOMContainer({ element });

        panel.stage.addChild(dom);
        app.render();

        expect(element.parentNode).toBe(app.renderer.renderPipes.dom['_tracker'].get(panel.canvas).overlay);

        panel.enabled = false;
        app.stage.addChild(dom);
        app.render();

        expect(element.parentNode).toBe(app.domContainerRoot);

        app.destroy(true, true);
    });
});
