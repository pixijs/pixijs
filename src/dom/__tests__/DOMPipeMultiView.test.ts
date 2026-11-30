import { DOMContainer } from '../DOMContainer';
import '../init';
import {
    attachCanvas,
    cleanupAfterEach,
    createCanvas,
    getWebGPURenderer,
    itLocalOnly,
    setupMultiViewApp,
    setupMultiViewRenderer,
    trackForCleanup,
} from '@test-utils';
import { Container } from '~/scene';

import type { Renderer } from '~/rendering';

/**
 * Moves a canvas into a wrapper of its own and returns the wrapper
 *
 * A canvas's DOM overlay is appended to the canvas's parent, so the wrapper holds exactly the elements laid
 * out over that canvas.
 * @param canvas - a canvas already on the page
 */
function wrap(canvas: HTMLCanvasElement): HTMLDivElement
{
    const wrapper = trackForCleanup(document.createElement('div'));

    document.body.appendChild(wrapper);
    wrapper.appendChild(canvas);

    return wrapper;
}

function domScene(): { stage: Container; dom: DOMContainer; element: HTMLDivElement }
{
    const stage = new Container();
    const element = document.createElement('div');
    const dom = stage.addChild(new DOMContainer({ element }));

    return { stage, dom, element };
}

interface Setup
{
    renderer: Renderer;
    canvasB: HTMLCanvasElement;
    main: HTMLDivElement;
    wrapperB: HTMLDivElement;
}

/** A WebGL multiView renderer with one added canvas, each canvas in its own wrapper */
async function setup(): Promise<Setup>
{
    const { renderer, canvases } = await setupMultiViewRenderer();
    const [main, wrapperB] = canvases.map(wrap);

    return { renderer, canvasB: canvases[1], main, wrapperB };
}

/** A WebGPU renderer with one added canvas, each canvas in its own wrapper */
async function setupWebGPU(): Promise<Setup>
{
    const renderer = trackForCleanup(await getWebGPURenderer());
    const canvasB = createCanvas({ left: 200 });

    renderer.addView({ canvas: canvasB });

    const main = wrap(attachCanvas(renderer.canvas as HTMLCanvasElement));

    return { renderer, canvasB, main, wrapperB: wrap(canvasB) };
}

/**
 * An application whose renderer has not drawn yet, with one added view, each canvas in its own wrapper
 * @param viewOptions - options for the added view
 * @param viewOptions.dom - whether the added canvas lays out DOM elements
 */
async function setupApp(viewOptions: { dom?: boolean } = {})
{
    const { app, canvases, views } = await setupMultiViewApp({ options: { autoStart: false }, viewOptions });
    const [, wrapperB] = canvases.map(wrap);

    return { app, canvasB: canvases[1], panel: views[1], wrapperB };
}

function watchDom(): MutationObserver
{
    const observer = new MutationObserver(() => null);

    observer.observe(document.body, { childList: true, subtree: true });

    return observer;
}

describe('DOMPipe multiView', () =>
{
    cleanupAfterEach();

    describe.each([
        ['WebGL', setup, it],
        ['WebGPU', setupWebGPU, itLocalOnly],
    ] as const)('on %s', (_name, setupBackend, test) =>
    {
        test('lays out each element over the canvas its scene was rendered to', async () =>
        {
            const { renderer, canvasB, main, wrapperB } = await setupBackend();
            const sceneA = domScene();
            const sceneB = domScene();

            renderer.render({ container: sceneB.stage, target: canvasB });
            renderer.render({ container: sceneA.stage });

            expect(main.contains(sceneA.element)).toBe(true);
            expect(wrapperB.contains(sceneB.element)).toBe(true);
        });
    });

    it('moves an element to the canvas of the scene its container moves to', async () =>
    {
        const { renderer, canvasB, main, wrapperB } = await setup();
        const { stage: stageA, dom, element } = domScene();
        const stageB = new Container();

        renderer.render({ container: stageB, target: canvasB });
        renderer.render({ container: stageA });

        expect(main.contains(element)).toBe(true);

        stageB.addChild(dom);
        renderer.render({ container: stageB, target: canvasB });
        renderer.render({ container: stageA });

        expect(wrapperB.contains(element)).toBe(true);
    });

    it('takes an element off the main canvas when its container moves to a canvas that has not rendered since', async () =>
    {
        const { renderer, canvasB, main } = await setup();
        const { stage: stageA, dom: moved, element: movedElement } = domScene();
        const staysElement = document.createElement('div');
        const stageB = new Container();

        stageA.addChild(new DOMContainer({ element: staysElement }));

        renderer.render({ container: stageB, target: canvasB });
        renderer.render({ container: stageA });

        expect(main.contains(movedElement)).toBe(true);
        expect(main.contains(staysElement)).toBe(true);

        stageB.addChild(moved);
        renderer.render({ container: stageA });

        expect(movedElement.parentNode).toBeNull();
        expect(main.contains(staysElement)).toBe(true);
    });

    it.each(['visible', 'renderable'] as const)(
        'removes the element of a container on a paused canvas once its %s is false',
        async (flag) =>
        {
            const { renderer, canvasB, wrapperB } = await setup();
            const sceneA = domScene();
            const sceneB = domScene();

            renderer.render({ container: sceneB.stage, target: canvasB });
            renderer.render({ container: sceneA.stage });

            expect(wrapperB.contains(sceneB.element)).toBe(true);

            sceneB.dom[flag] = false;
            renderer.render({ container: sceneA.stage });

            expect(sceneB.element.parentNode).toBeNull();
        }
    );

    it('keeps a shown element on a paused canvas', async () =>
    {
        const { renderer, canvasB, wrapperB } = await setup();
        const sceneA = domScene();
        const sceneB = domScene();

        renderer.render({ container: sceneB.stage, target: canvasB });
        renderer.render({ container: sceneA.stage });
        renderer.render({ container: sceneA.stage });
        renderer.render({ container: sceneA.stage });

        expect(wrapperB.contains(sceneB.element)).toBe(true);
    });

    it('lays out a container shown again once its canvas renders', async () =>
    {
        const { renderer, canvasB, wrapperB } = await setup();
        const sceneA = domScene();
        const sceneB = domScene();

        renderer.render({ container: sceneB.stage, target: canvasB });
        renderer.render({ container: sceneA.stage });

        sceneB.dom.visible = false;
        renderer.render({ container: sceneA.stage });

        expect(sceneB.element.parentNode).toBeNull();

        sceneB.dom.visible = true;
        renderer.render({ container: sceneB.stage, target: canvasB });

        expect(wrapperB.contains(sceneB.element)).toBe(true);
    });

    it('keeps a focused input in place when one stage renders to two views', async () =>
    {
        const { app } = await setupMultiViewApp({ views: 0, options: { autoStart: false } });

        app.addView({ canvas: createCanvas({ left: 200 }), stage: app.stage });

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
    });

    it.each([
        ['the main canvas', ['main', 'minimap', 'main', 'minimap']],
        ['the minimap', ['minimap', 'main', 'minimap']],
    ])('keeps an element shared with a minimap on the main canvas when %s renders first', async (_first, order) =>
    {
        const { renderer, canvasB: minimap, main } = await setup();
        const world = new Container();
        const element = document.createElement('div');

        world.addChild(new DOMContainer({ element }));

        for (const target of order)
        {
            renderer.render({ container: world, target: target === 'minimap' ? minimap : undefined });
        }

        expect(main.contains(element)).toBe(true);
    });

    it('moves an element off a paused view when its container moves to the primary stage', async () =>
    {
        const { app, panel, wrapperB } = await setupApp();
        const element = document.createElement('div');
        const dom = panel.stage.addChild(new DOMContainer({ element }));

        app.render();

        expect(wrapperB.contains(element)).toBe(true);

        panel.enabled = false;
        app.stage.addChild(dom);
        app.render();

        expect(element.parentNode).toBe(app.domContainerRoot);
    });

    it('takes a removed view\'s overlay off the page until a view renders its stage again', async () =>
    {
        const { app, canvasB, panel, wrapperB } = await setupApp();
        const { stage } = panel;
        const element = document.createElement('div');

        stage.addChild(new DOMContainer({ element }));
        app.render();

        expect(wrapperB.contains(element)).toBe(true);

        app.removeView(panel);

        expect([...wrapperB.children]).toEqual([canvasB]);
        expect(element.isConnected).toBe(false);

        app.render();
        app.render();

        expect(element.isConnected).toBe(false);

        const canvas = createCanvas({ left: 400 });
        const wrapper = wrap(canvas);

        app.addView({ canvas, stage });
        app.render();

        expect(wrapper.contains(element)).toBe(true);
    });

    it('keeps the elements of a view that opted out of DOM rendering off the page', async () =>
    {
        const { app, canvasB, panel, wrapperB } = await setupApp({ dom: false });
        const element = document.createElement('div');

        panel.stage.addChild(new DOMContainer({ element }));
        app.render();
        app.render();

        expect(element.isConnected).toBe(false);
        expect([...wrapperB.children]).toEqual([canvasB]);
    });
});
