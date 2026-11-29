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
import { Rectangle } from '~/maths';
import { Container, Graphics } from '~/scene';

import type { FederatedEvent } from '~/events';
import type { CanvasView, Renderer } from '~/rendering';

/**
 * Moves a canvas into a wrapper of its own and returns the wrapper
 *
 * A canvas's accessibility overlay is appended to the canvas's parent, so the wrapper holds exactly the
 * accessible divs laid out over that canvas.
 * @param canvas - a canvas already on the page
 */
function wrap(canvas: HTMLCanvasElement): HTMLDivElement
{
    const wrapper = trackForCleanup(document.createElement('div'));

    document.body.appendChild(wrapper);
    wrapper.appendChild(canvas);

    return wrapper;
}

function accessibleButton(): Container
{
    const button = new Container();

    button.accessible = true;
    button.hitArea = new Rectangle(0, 0, 10, 10);

    return button;
}

/**
 * Accessibility turned on for a renderer whose canvases are already in their wrappers, with a stage and an
 * accessible button for each canvas
 * @param renderer - the renderer
 * @param canvases - its canvases, the main one first
 * @param views - its views, the main one first
 */
function scenes(renderer: Renderer, canvases: HTMLCanvasElement[], views: CanvasView[])
{
    const [main, wrapperB] = canvases.map(wrap);
    const stageA = new Container();
    const stageB = new Container();
    const childA = stageA.addChild(accessibleButton());
    const childB = stageB.addChild(accessibleButton());

    renderer.accessibility.setAccessibilityEnabled(true);

    return { renderer, canvasB: canvases[1], viewB: views[1], main, wrapperB, stageA, childA, stageB, childB };
}

/**
 * A WebGL multiView renderer with one added canvas and a scene for each canvas
 * @param viewOptions - options for the added view
 * @param viewOptions.events - whether the added canvas takes events
 * @param viewOptions.accessibility - whether the added canvas gets an accessibility overlay
 */
async function setup(viewOptions: { events?: boolean; accessibility?: boolean } = {})
{
    const { renderer, canvases, views } = await setupMultiViewRenderer({ viewOptions });

    return scenes(renderer, canvases, views);
}

/** A WebGPU renderer with one added canvas and a scene for each canvas */
async function setupWebGPU()
{
    const renderer = trackForCleanup(await getWebGPURenderer());
    const canvasB = createCanvas({ left: 200 });

    renderer.addView({ canvas: canvasB });

    return scenes(renderer, [attachCanvas(renderer.canvas as HTMLCanvasElement), canvasB], [...renderer.views]);
}

/** An application with accessibility on and one added view, its canvas in its own wrapper */
async function setupApp()
{
    const { app, canvases, views } = await setupMultiViewApp({ options: { autoStart: false } });
    const [, wrapperB] = canvases.map(wrap);

    app.renderer.accessibility.setAccessibilityEnabled(true);

    return { app, panel: views[1], wrapperB };
}

function watchDom(): MutationObserver
{
    const observer = new MutationObserver(() => null);

    observer.observe(document.body, { childList: true, subtree: true });

    return observer;
}

describe('AccessibilitySystem multiView', () =>
{
    cleanupAfterEach();

    describe.each([
        ['WebGL', setup, it],
        ['WebGPU', setupWebGPU, itLocalOnly],
    ] as const)('on %s', (_name, setupBackend, test) =>
    {
        test('lays out each accessible div over the canvas its scene was rendered to', async () =>
        {
            const { renderer, canvasB, main, wrapperB, stageA, childA, stageB, childB } = await setupBackend();

            renderer.render({ container: stageA });
            renderer.render({ container: stageB, target: canvasB });

            expect(childA._accessibleDiv.parentNode).toBe(renderer.accessibility.div);
            expect(main.contains(childA._accessibleDiv)).toBe(true);
            expect(wrapperB.contains(childB._accessibleDiv)).toBe(true);
        });
    });

    it('keeps an added canvas\'s divs while only the main canvas renders', async () =>
    {
        const { renderer, canvasB, wrapperB, stageA, stageB, childB } = await setup();

        renderer.render({ container: stageA });
        renderer.render({ container: stageB, target: canvasB });

        const div = childB._accessibleDiv;

        renderer.render({ container: stageA });
        renderer.render({ container: stageA });

        expect(childB._accessibleDiv).toBe(div);
        expect(wrapperB.contains(div)).toBe(true);
    });

    it('sends a click on an accessible div to the object it stands for', async () =>
    {
        const { renderer, canvasB, stageA, childA, stageB, childB } = await setup();
        const onClickA = jest.fn();
        const onClickB = jest.fn();

        childA.eventMode = 'static';
        childB.eventMode = 'static';
        childA.on('click', (e: FederatedEvent) => onClickA(e.manager.rootTarget));
        childB.on('click', (e: FederatedEvent) => onClickB(e.manager.rootTarget));

        renderer.render({ container: stageA });
        renderer.render({ container: stageB, target: canvasB });

        childB._accessibleDiv.dispatchEvent(new MouseEvent('click'));

        expect(onClickB).toHaveBeenCalledTimes(1);
        expect(onClickB).toHaveBeenCalledWith(stageB);
        expect(onClickA).not.toHaveBeenCalled();

        childA._accessibleDiv.dispatchEvent(new MouseEvent('click'));

        expect(onClickA).toHaveBeenCalledTimes(1);
        expect(onClickA).toHaveBeenCalledWith(stageA);
        expect(onClickB).toHaveBeenCalledTimes(1);
    });

    it('drops a click on an accessible div whose canvas opted out of events', async () =>
    {
        const { renderer, canvasB, wrapperB, stageA, stageB, childB } = await setup({ events: false });
        const onClick = jest.fn();

        childB.eventMode = 'static';
        childB.on('click', onClick);

        renderer.render({ container: stageA });
        renderer.render({ container: stageB, target: canvasB });

        expect(wrapperB.contains(childB._accessibleDiv)).toBe(true);

        childB._accessibleDiv.dispatchEvent(new MouseEvent('click'));

        expect(onClick).not.toHaveBeenCalled();
    });

    it('clamps a div sized from bounds to its own canvas', async () =>
    {
        const { renderer } = await setupMultiViewRenderer({ views: 0, options: { width: 200, height: 200 } });
        const canvas = createCanvas({ left: 300, width: 60, height: 40 });
        const stage = new Container();
        const panel = stage.addChild(new Graphics().rect(10, 10, 200, 200).fill(0xff0000));

        renderer.addView({ canvas });
        renderer.accessibility.setAccessibilityEnabled(true);
        panel.accessible = true;
        renderer.render({ container: stage, target: canvas });

        const { style } = panel._accessibleDiv;

        expect([style.left, style.top, style.width, style.height]).toEqual(['10px', '10px', '50px', '30px']);
    });

    it('takes an added canvas\'s overlay off the page when its view is removed', async () =>
    {
        const { renderer, canvasB, viewB, wrapperB, stageB, childB } = await setup();

        renderer.render({ container: stageB, target: canvasB });

        const div = childB._accessibleDiv;

        expect(wrapperB.contains(div)).toBe(true);

        renderer.removeView(viewB);

        expect(div.isConnected).toBe(false);
        expect([...wrapperB.children]).toEqual([canvasB]);
    });

    it('gives no overlay to a canvas that opted out of accessibility', async () =>
    {
        const { renderer, canvasB, wrapperB, stageA, childA, stageB, childB } = await setup({ accessibility: false });

        renderer.render({ container: stageA });
        renderer.render({ container: stageB, target: canvasB });

        expect(childB._accessibleDiv).toBeNull();
        expect([...wrapperB.children]).toEqual([canvasB]);
        expect(childA._accessibleDiv.parentNode).toBe(renderer.accessibility.div);
    });

    it('lays an added canvas\'s divs over it again after accessibility is turned off and on', async () =>
    {
        const { renderer, canvasB, wrapperB, stageB, childB } = await setup();

        renderer.render({ container: stageB, target: canvasB });

        expect(wrapperB.contains(childB._accessibleDiv)).toBe(true);

        renderer.accessibility.setAccessibilityEnabled(false);
        renderer.accessibility.setAccessibilityEnabled(true);
        renderer.render({ container: stageB, target: canvasB });

        expect(wrapperB.contains(childB._accessibleDiv)).toBe(true);
    });

    it('moves a div to the canvas of the stage its object moves to', async () =>
    {
        const { app, panel, wrapperB } = await setupApp();
        const button = panel.stage.addChild(accessibleButton());

        for (let i = 0; i < 3; i++) app.render();

        expect(wrapperB.contains(button._accessibleDiv)).toBe(true);

        app.stage.addChild(button);

        for (let i = 0; i < 3; i++) app.render();

        expect(button._accessibleDiv.parentNode).toBe(app.renderer.accessibility.div);
    });

    it('moves a div off a paused view for good when its object moves to the main stage', async () =>
    {
        const { app, panel, wrapperB } = await setupApp();
        const button = panel.stage.addChild(accessibleButton());

        app.render();

        expect(wrapperB.contains(button._accessibleDiv)).toBe(true);

        panel.enabled = false;
        app.stage.addChild(button);
        app.render();

        expect(button._accessibleDiv.parentNode).toBe(app.renderer.accessibility.div);

        panel.enabled = true;
        app.render();

        expect(button._accessibleDiv.parentNode).toBe(app.renderer.accessibility.div);
    });

    it('keeps a div in the main overlay when one scene renders to two views', async () =>
    {
        const { app } = await setupApp();
        const mirror = wrap(createCanvas({ left: 400 }));

        app.addView({ canvas: mirror.firstElementChild as HTMLCanvasElement, stage: app.stage });

        const button = app.stage.addChild(accessibleButton());

        app.render();

        const div = button._accessibleDiv;
        const mutations = watchDom();

        app.render();
        app.render();

        expect(mutations.takeRecords()).toHaveLength(0);
        expect(button._accessibleDiv).toBe(div);
        expect(div.parentNode).toBe(app.renderer.accessibility.div);
        expect(mirror.contains(div)).toBe(false);

        mutations.disconnect();
    });

    it('gives a shared object\'s div to the main canvas when a custom loop renders the minimap first', async () =>
    {
        const { renderer, canvases } = await setupMultiViewRenderer();
        const [, minimapWrapper] = canvases.map(wrap);
        const [, minimap] = canvases;
        const world = new Container();
        const button = world.addChild(accessibleButton());

        renderer.accessibility.setAccessibilityEnabled(true);
        renderer.render({ container: world, target: minimap });
        renderer.render({ container: world });

        const mutations = watchDom();

        renderer.render({ container: world, target: minimap });
        renderer.render({ container: world });

        expect(mutations.takeRecords()).toHaveLength(0);
        expect(button._accessibleDiv.parentNode).toBe(renderer.accessibility.div);
        expect(minimapWrapper.contains(button._accessibleDiv)).toBe(false);

        mutations.disconnect();
    });
});
