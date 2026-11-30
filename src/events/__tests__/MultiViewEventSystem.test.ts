import {
    cleanupAfterEach,
    createCanvas,
    pointerEvent,
    setupMultiViewRenderer,
    waitFor,
} from '@test-utils';
import { Rectangle } from '~/maths';
import { Container, Graphics } from '~/scene';

import type { EventSystemFeatures } from '../EventSystem';
import type { FederatedPointerEvent } from '../FederatedPointerEvent';
import type { MultiViewSetupOptions } from '@test-utils';
import type { CanvasView, CanvasViewOptions, WebGLOptions, WebGLRenderer } from '~/rendering';

type SetupOptions = MultiViewSetupOptions<WebGLOptions, CanvasViewOptions>;

interface Scene
{
    stage: Container;
    graphics: Graphics;
}

/** A stage with an interactive 50x50 square at its origin */
function createScene(): Scene
{
    const stage = new Container();
    const graphics = stage.addChild(new Graphics().rect(0, 0, 50, 50).fill(0xFFFFFF));

    graphics.eventMode = 'static';

    return { stage, graphics };
}

/**
 * A multiView WebGL renderer with the main canvas A at client (0, 0) and an added canvas B at (200, 0),
 * both 100x100, each showing its own scene
 * @param setupOptions - options for the renderer and the added view
 */
async function setup(setupOptions: SetupOptions = {})
{
    const { renderer, canvases, views } = await setupMultiViewRenderer(setupOptions);
    const [canvasA, canvasB] = canvases;
    const sceneA = createScene();
    const sceneB = createScene();

    renderer.render({ container: sceneA.stage });
    renderer.render({ container: sceneB.stage, target: canvasB });

    return { renderer, canvasA, canvasB, viewB: views[1], sceneA, sceneB };
}

/**
 * Records the global position of every event of a type that a target receives
 * @param target - the object to listen on
 * @param type - the federated event type
 */
function record(target: Container, type: string): number[][]
{
    const points: number[][] = [];

    target.on(type, (e: FederatedPointerEvent) => points.push([e.global.x, e.global.y]));

    return points;
}

/**
 * Moves the pointer to a client position; the browser reports moves to the document
 * @param clientX - the client x to move to
 * @param clientY - the client y to move to
 * @param init - any other field of the event, such as `buttons`
 */
function move(clientX: number, clientY: number, init: PointerEventInit = {}): void
{
    document.dispatchEvent(pointerEvent('pointermove', { clientX, clientY, ...init }));
}

/**
 * Dispatches a pointer event on an element at a client position
 * @param target - the element to dispatch on
 * @param type - the native event type, such as `pointerdown`
 * @param clientX - the event's client x
 * @param clientY - the event's client y
 * @param init - any other field of the event, such as `buttons`
 */
function fire(target: EventTarget, type: string, clientX: number, clientY: number, init: PointerEventInit = {}): void
{
    target.dispatchEvent(pointerEvent(type, { clientX, clientY, ...init }));
}

// The browser fires these as the pointer crosses a canvas edge. A canvas's pointerover clears its cached
// client rect and its pointerleave clears hover on that canvas, so tests fire them as a real pointer would.
function enter(canvas: HTMLCanvasElement, clientX: number, clientY: number): void
{
    fire(canvas, 'pointerover', clientX, clientY);
}

function leave(canvas: HTMLCanvasElement, clientX: number, clientY: number): void
{
    fire(canvas, 'pointerleave', clientX, clientY);
}

/** How a user produces each input over a canvas, at a client x and client y 25 */
const inputs = {
    pointerdown: (canvas: HTMLCanvasElement, clientX: number) => fire(canvas, 'pointerdown', clientX, 25),
    pointermove: (_canvas: HTMLCanvasElement, clientX: number) => move(clientX, 25),
    wheel: (canvas: HTMLCanvasElement, clientX: number) =>
        canvas.dispatchEvent(new WheelEvent('wheel', { clientX, clientY: 25, deltaY: 10, bubbles: true })),
    contextmenu: (canvas: HTMLCanvasElement, clientX: number) =>
        canvas.dispatchEvent(new MouseEvent('contextmenu', { clientX, clientY: 25, bubbles: true, cancelable: true })),
};

type Input = keyof typeof inputs;

/** Puts a canvas showing a scene at client (200, 0) that the renderer must not route events to */
type CreateUnrouted = () => Promise<{ canvas: HTMLCanvasElement; scene: Scene }>;

/** Takes an added view off the renderer */
type RemoveView = (renderer: WebGLRenderer, view: CanvasView) => void;

/** Each event feature, the scene event it gates and the input that produces that event */
const features: [keyof EventSystemFeatures, string, Input][] = [
    ['move', 'pointermove', 'pointermove'],
    ['globalMove', 'globalpointermove', 'pointermove'],
    ['click', 'pointerdown', 'pointerdown'],
    ['wheel', 'wheel', 'wheel'],
];

// part of a panned world that lies left of canvas B: client (25, 25) over canvas A maps to (-175, 25)
// in B's space, which is inside this rect
function addOffCanvasObject(stage: Container): Graphics
{
    const offCanvas = stage.addChild(new Graphics().rect(-200, 0, 50, 50).fill(0xFFFFFF));

    offCanvas.eventMode = 'static';

    return offCanvas;
}

describe('Multi-view EventSystem', () =>
{
    cleanupAfterEach();

    describe('routing', () =>
    {
        it.each<[string, SetupOptions, Input]>([
            ['pointerdown', {}, 'pointerdown'],
            ['pointerdown with useBackBuffer', { options: { useBackBuffer: true } }, 'pointerdown'],
            ['wheel', {}, 'wheel'],
            ['contextmenu', {}, 'contextmenu'],
        ])('hit-tests a %s on each canvas against that canvas\'s scene', async (_label, setupOptions, input) =>
        {
            const { canvasA, canvasB, sceneA, sceneB } = await setup(setupOptions);
            const hitsA = record(sceneA.graphics, input);
            const hitsB = record(sceneB.graphics, input);

            // canvas B sits at client (200, 0), so client (225, 25) is its local (25, 25)
            inputs[input](canvasB, 225);

            expect(hitsB).toEqual([[25, 25]]);
            expect(hitsA).toEqual([]);

            inputs[input](canvasA, 25);

            expect(hitsA).toEqual([[25, 25]]);
            expect(hitsB).toHaveLength(1);
        });

        it('dispatches only the main canvas\'s events through rootBoundary', async () =>
        {
            const { renderer, canvasA, canvasB } = await setup();
            const rootDowns = jest.fn();

            renderer.events.rootBoundary.dispatch.on('pointerdown', rootDowns);

            fire(canvasB, 'pointerdown', 225, 25);

            expect(rootDowns).not.toHaveBeenCalled();

            fire(canvasA, 'pointerdown', 25, 25);

            expect(rootDowns).toHaveBeenCalledTimes(1);
        });

        it('routes document moves to each canvas in its own coordinates', async () =>
        {
            const { sceneA, sceneB } = await setup();
            const movesA = record(sceneA.graphics, 'pointermove');
            const movesB = record(sceneB.graphics, 'pointermove');

            // no pointerover precedes the moves, as when the pointer already rests on B when it is added
            move(25, 25);

            expect(movesA).toEqual([[25, 25]]);
            expect(movesB).toEqual([]);

            move(225, 25);

            expect(movesA).toHaveLength(1);
            expect(movesB).toEqual([[25, 25]]);
        });

        it('fires pointerup on the canvas the release landed on', async () =>
        {
            const { canvasB, sceneB } = await setup();
            const ups = record(sceneB.graphics, 'pointerup');

            fire(canvasB, 'pointerdown', 225, 25);
            fire(canvasB, 'pointerup', 225, 25);

            expect(ups).toEqual([[25, 25]]);
        });

        it('fires pointerover and pointerout on each canvas\'s scene as the pointer crosses canvases', async () =>
        {
            const { canvasA, canvasB, sceneA, sceneB } = await setup();
            const overA = record(sceneA.graphics, 'pointerover');
            const outA = record(sceneA.graphics, 'pointerout');
            const overB = record(sceneB.graphics, 'pointerover');
            const outB = record(sceneB.graphics, 'pointerout');

            enter(canvasA, 25, 25);
            move(25, 25);

            expect(overA).toHaveLength(1);

            move(90, 90);

            expect(outA).toHaveLength(1);

            leave(canvasA, 105, 25);
            enter(canvasB, 225, 25);
            move(225, 25);

            expect(overB).toEqual([[25, 25]]);
            expect(overA).toHaveLength(1);
            expect(outA).toHaveLength(1);

            move(225, 90);

            expect(outB).toHaveLength(1);
        });

        it('applies a cursor to the hovered canvas only', async () =>
        {
            const { canvasA, canvasB, sceneB } = await setup();

            sceneB.graphics.cursor = 'pointer';

            move(225, 25);

            expect(canvasB.style.cursor).toBe('pointer');
            expect(canvasA.style.cursor).not.toBe('pointer');
        });

        it('keeps the public pointer state in the main canvas\'s coordinates', async () =>
        {
            const { renderer, sceneB } = await setup();
            const movesB = record(sceneB.graphics, 'pointermove');

            // over canvas B, which maps the same move to its local (25, 30)
            move(225, 30);

            expect(movesB).toEqual([[25, 30]]);
            expect(renderer.events.pointer.global.x).toBe(225);
            expect(renderer.events.pointer.global.y).toBe(30);
        });

        it('maps an added canvas\'s events through its own resolution', async () =>
        {
            // addView at resolution 2 makes the 100px canvas's backing store 200px
            const { canvasB, sceneB } = await setup({ viewOptions: { resolution: 2 } });
            const downs = record(sceneB.graphics, 'pointerdown');

            fire(canvasB, 'pointerdown', 230, 30);

            expect(downs).toEqual([[30, 30]]);
        });

        it('hit-tests against the scene last rendered to each canvas', async () =>
        {
            const { renderer, canvasB, sceneB } = await setup();
            const other = createScene();
            const downsB = record(sceneB.graphics, 'pointerdown');
            const downsOther = record(other.graphics, 'pointerdown');

            renderer.render({ container: other.stage, target: canvasB });
            fire(canvasB, 'pointerdown', 225, 25);

            expect(downsOther).toEqual([[25, 25]]);
            expect(downsB).toEqual([]);
        });

        it('fires pointerover on a dynamic object that moves under a resting pointer', async () =>
        {
            const { renderer, sceneA } = await setup();
            const overs = record(sceneA.graphics, 'pointerover');

            sceneA.graphics.eventMode = 'dynamic';
            move(75, 25);

            expect(overs).toEqual([]);

            sceneA.graphics.x = 50;
            renderer.render({ container: sceneA.stage });

            // the events ticker replays the last move once the pointer has rested a few frames
            await waitFor(() => overs.length > 0);

            expect(overs).toEqual([[75, 25]]);
        });

        it.each<[string, CreateUnrouted]>([
            ['a view with events: false', async () =>
            {
                const { canvasB, sceneB } = await setup({ viewOptions: { events: false } });

                return { canvas: canvasB, scene: sceneB };
            }],
            ['a canvas rendered to without addView', async () =>
            {
                const { renderer } = await setupMultiViewRenderer({ views: 0 });
                const canvas = createCanvas({ left: 200 });
                const scene = createScene();

                renderer.render({ container: scene.stage, target: canvas });

                return { canvas, scene };
            }],
        ])('sends no events to %s', async (_label, create) =>
        {
            const { canvas, scene } = await create();
            const downs = record(scene.graphics, 'pointerdown');
            const moves = record(scene.graphics, 'pointermove');

            fire(canvas, 'pointerdown', 225, 25);
            move(225, 25);

            expect(downs).toEqual([]);
            expect(moves).toEqual([]);
            // no listeners were bound, so the browser keeps its default touch gestures on it
            expect(canvas.style.touchAction).toBe('');
        });
    });

    describe('moves beyond an added canvas', () =>
    {
        it.each([true, false])('keeps a drag begun on an added canvas going over another canvas until it is released'
            + ' there (globalMove %s)', async (globalMove) =>
        {
            const { renderer, canvasA, canvasB, sceneA, sceneB } = await setup();

            renderer.events.features.globalMove = globalMove;

            // a pannable world: the stage takes pointer events beyond the canvas edge too
            sceneB.stage.eventMode = 'static';
            sceneB.stage.hitArea = new Rectangle(-1000, -1000, 2000, 2000);

            const movesB = record(sceneB.stage, 'pointermove');
            const globalB = record(sceneB.graphics, 'globalpointermove');
            const upsB = record(sceneB.graphics, 'pointerup');
            const upsOutsideB = record(sceneB.graphics, 'pointerupoutside');
            const upsA = record(sceneA.graphics, 'pointerup');

            enter(canvasB, 225, 25);
            fire(canvasB, 'pointerdown', 225, 25);
            leave(canvasB, 175, 25);
            enter(canvasA, 25, 25);
            move(25, 25);
            move(30, 30);

            expect(movesB).toEqual([[-175, 25], [-170, 30]]);
            expect(globalB).toHaveLength(globalMove ? 2 : 0);

            // released over A's square: A gets the pointerup, the pressing view B its pointerupoutside
            fire(canvasA, 'pointerup', 30, 30);

            expect(upsA).toEqual([[30, 30]]);
            expect(upsOutsideB).toHaveLength(1);
            expect(upsB).toEqual([]);

            // the drag is over, so moves over A no longer reach B
            move(35, 35);

            expect(movesB).toHaveLength(2);
            expect(globalB).toHaveLength(globalMove ? 2 : 0);
        });

        it('fires globalpointermove on the main scene for every page move and on an added scene only over its canvas',
            async () =>
            {
                const { canvasA, canvasB, sceneA, sceneB } = await setup();
                const offCanvas = addOffCanvasObject(sceneB.stage);
                const globalA = record(sceneA.graphics, 'globalpointermove');
                const globalB = record(sceneB.graphics, 'globalpointermove');
                const globalOff = record(offCanvas, 'globalpointermove');
                const overOff = record(offCanvas, 'pointerover');

                // over canvas A, then over no canvas at all
                enter(canvasA, 25, 25);
                move(25, 25);
                move(600, 300);

                expect(globalA).toHaveLength(2);
                expect(globalB).toEqual([]);
                expect(globalOff).toEqual([]);
                expect(overOff).toEqual([]);

                leave(canvasA, 105, 25);
                enter(canvasB, 225, 25);
                move(225, 25);

                expect(globalA).toHaveLength(3);
                expect(globalB).toEqual([[25, 25]]);
            });

        it.each([
            ['with click events', {}],
            ['with click disabled', { eventFeatures: { click: false } }],
        ])('clears hover on an added canvas the pointer leaves, without hovering objects beyond it (%s)',
            async (_label, viewOptions) =>
            {
                const { canvasA, canvasB, sceneB } = await setup({ viewOptions });
                const offCanvas = addOffCanvasObject(sceneB.stage);
                const outB = record(sceneB.graphics, 'pointerout');
                const globalB = record(sceneB.graphics, 'globalpointermove');
                const overOff = record(offCanvas, 'pointerover');

                enter(canvasB, 225, 25);
                move(225, 25);

                expect(globalB).toHaveLength(1);

                leave(canvasB, 175, 25);
                enter(canvasA, 25, 25);
                move(25, 25);
                move(30, 30);

                expect(outB).toHaveLength(1);
                expect(overOff).toEqual([]);
                expect(globalB).toHaveLength(1);
            });

        it('sends no moves to an added canvas after a click on it once the pointer is over another canvas', async () =>
        {
            const { canvasA, canvasB, sceneB } = await setup();
            const offCanvas = addOffCanvasObject(sceneB.stage);
            const clicks = record(sceneB.graphics, 'click');
            const overOff = record(offCanvas, 'pointerover');
            const globalB = record(sceneB.graphics, 'globalpointermove');

            // the press and release land on the same object, so the boundary keeps its press entry
            enter(canvasB, 225, 25);
            fire(canvasB, 'pointerdown', 225, 25, { buttons: 1 });
            fire(canvasB, 'pointerup', 225, 25);

            expect(clicks).toHaveLength(1);

            leave(canvasB, 175, 25);
            enter(canvasA, 25, 25);
            move(25, 25);

            expect(overOff).toEqual([]);
            expect(globalB).toEqual([]);
        });

        it('sends nothing to an added canvas during a drag begun on another canvas after a click on it', async () =>
        {
            const { canvasA, canvasB, sceneB } = await setup();
            const offCanvas = addOffCanvasObject(sceneB.stage);
            const overOff = record(offCanvas, 'pointerover');
            const globalB = record(sceneB.graphics, 'globalpointermove');

            enter(canvasB, 225, 25);
            fire(canvasB, 'pointerdown', 225, 25, { buttons: 1 });
            fire(canvasB, 'pointerup', 225, 25);

            // the minimap was clicked; now the main world is dragged
            leave(canvasB, 175, 25);
            enter(canvasA, 25, 25);
            fire(canvasA, 'pointerdown', 25, 25, { buttons: 1 });
            move(30, 30, { buttons: 1 });
            move(40, 40, { buttons: 1 });
            fire(canvasA, 'pointerup', 40, 40);

            expect(overOff).toEqual([]);
            expect(globalB).toEqual([]);
        });

        it('ends a drag that returns to its added canvas with pointerup, then sends that canvas no moves', async () =>
        {
            const { canvasA, canvasB, sceneB } = await setup();
            const offCanvas = addOffCanvasObject(sceneB.stage);
            const ups = record(sceneB.graphics, 'pointerup');
            const upsOutside = record(sceneB.graphics, 'pointerupoutside');

            enter(canvasB, 225, 25);
            fire(canvasB, 'pointerdown', 225, 25, { buttons: 1 });
            leave(canvasB, 175, 25);
            enter(canvasA, 25, 25);
            move(25, 25, { buttons: 1 });
            leave(canvasA, 105, 25);
            enter(canvasB, 225, 25);
            move(225, 25, { buttons: 1 });
            fire(canvasB, 'pointerup', 225, 25);

            expect(ups).toHaveLength(1);
            expect(upsOutside).toEqual([]);

            // the drag hit-tested beyond the canvas while it was held; only what follows the release matters
            const overOff = record(offCanvas, 'pointerover');
            const globalB = record(sceneB.graphics, 'globalpointermove');

            leave(canvasB, 175, 25);
            enter(canvasA, 25, 25);
            move(25, 25);

            expect(overOff).toEqual([]);
            expect(globalB).toEqual([]);
        });

        it('sends no moves to an added canvas that is not in the document', async () =>
        {
            const { renderer } = await setup();
            const detached = document.createElement('canvas');
            const scene = createScene();

            detached.width = 100;
            detached.height = 100;
            renderer.addView({ canvas: detached });
            renderer.render({ container: scene.stage, target: detached });

            const moves = record(scene.graphics, 'pointermove');
            const globalMoves = record(scene.graphics, 'globalpointermove');

            move(25, 25);

            expect(moves).toEqual([]);
            expect(globalMoves).toEqual([]);
        });

        it('skips the hit-test of an added canvas the pointer is away from', async () =>
        {
            // a performance property with no public signal: each skipped view saves a scene traversal per move
            const { renderer, canvasA, canvasB } = await setup();
            const mapEventB = jest.spyOn(renderer.events.boundaryForElement(canvasB), 'mapEvent');

            // the first move measures B's rect in place, the next reuses it
            enter(canvasA, 25, 25);
            move(25, 25);
            move(30, 30);
            fire(canvasA, 'pointerdown', 30, 30);
            fire(canvasA, 'pointerup', 30, 30);

            expect(mapEventB).not.toHaveBeenCalled();
        });
    });

    describe('features', () =>
    {
        it.each(features)('stops and restores %s on every canvas when the renderer-wide feature toggles',
            async (feature, event, input) =>
            {
                const { renderer, canvasA, canvasB, sceneA, sceneB } = await setup();
                const hitsA = record(sceneA.graphics, event);
                const hitsB = record(sceneB.graphics, event);

                renderer.events.features[feature] = false;
                inputs[input](canvasA, 25);
                inputs[input](canvasB, 225);

                expect(hitsA).toEqual([]);
                expect(hitsB).toEqual([]);

                // view B sets no override, so it follows the renderer-wide feature back on
                renderer.events.features[feature] = true;
                inputs[input](canvasA, 25);
                inputs[input](canvasB, 225);

                expect(hitsA).toContainEqual([25, 25]);
                expect(hitsB).toEqual([[25, 25]]);
            });

        it.each(features)('keeps an added view\'s %s opt-out while the renderer-wide feature toggles',
            async (feature, event, input) =>
            {
                const { renderer, canvasA, canvasB, sceneA, sceneB } = await setup({
                    viewOptions: { eventFeatures: { [feature]: false } },
                });
                const hitsA = record(sceneA.graphics, event);
                const hitsB = record(sceneB.graphics, event);

                renderer.events.features[feature] = false;
                renderer.events.features[feature] = true;
                inputs[input](canvasA, 25);
                inputs[input](canvasB, 225);

                // the main view follows the renderer-wide feature
                expect(hitsA).toContainEqual([25, 25]);
                expect(hitsB).toEqual([]);
            });
    });

    describe('view lifecycle', () =>
    {
        it.each<[string, RemoveView]>([
            ['its view is removed', (renderer, view) => renderer.removeView(view)],
            ['its canvas source is destroyed', (_renderer, view) => view.source.destroy()],
        ])('stops sending events to an added canvas once %s', async (_label, remove) =>
        {
            const { renderer, canvasB, viewB, sceneB } = await setup();
            const downs = record(sceneB.graphics, 'pointerdown');
            const moves = record(sceneB.graphics, 'pointermove');

            remove(renderer, viewB);
            fire(canvasB, 'pointerdown', 225, 25);
            move(225, 25);

            expect(downs).toEqual([]);
            expect(moves).toEqual([]);
            expect(canvasB.style.touchAction).toBe('');
        });

        it('unbinds only the main canvas on setTargetElement(null), even after another render', async () =>
        {
            const { renderer, canvasA, canvasB, sceneA, sceneB } = await setup();
            const downsA = record(sceneA.graphics, 'pointerdown');
            const downsB = record(sceneB.graphics, 'pointerdown');

            renderer.events.setTargetElement(null);
            renderer.render({ container: sceneA.stage });
            fire(canvasA, 'pointerdown', 25, 25);
            fire(canvasB, 'pointerdown', 225, 25);

            expect(renderer.events.domElement).toBeNull();
            expect(downsA).toEqual([]);
            expect(downsB).toEqual([[25, 25]]);
        });

        it('unbinds every canvas when the renderer is destroyed', async () =>
        {
            const { renderer, canvasA, canvasB, sceneA, sceneB } = await setup();
            const downsA = record(sceneA.graphics, 'pointerdown');
            const downsB = record(sceneB.graphics, 'pointerdown');
            const movesA = record(sceneA.graphics, 'pointermove');

            renderer.destroy();
            fire(canvasA, 'pointerdown', 25, 25);
            fire(canvasB, 'pointerdown', 225, 25);
            move(25, 25);

            expect(downsA).toEqual([]);
            expect(downsB).toEqual([]);
            expect(movesA).toEqual([]);
            expect(canvasA.style.touchAction).toBe('');
            expect(canvasB.style.touchAction).toBe('');
        });
    });

    describe('touch events in a browser without pointer events', () =>
    {
        async function setupTouch()
        {
            const { renderer, canvases } = await setupMultiViewRenderer({ views: 0 });
            const canvasA = canvases[0];

            // the flags decide which listeners a canvas gets when it registers, so rebind the main canvas
            renderer.events.setTargetElement(null);
            Object.assign(renderer.events, { supportsPointerEvents: false, supportsTouchEvents: true });
            renderer.events.setTargetElement(canvasA);

            const canvasB = createCanvas({ left: 200 });
            const sceneA = createScene();
            const sceneB = createScene();

            renderer.addView({ canvas: canvasB });
            renderer.render({ container: sceneA.stage });
            renderer.render({ container: sceneB.stage, target: canvasB });

            return { canvasA, canvasB, sceneA, sceneB };
        }

        function touchEvent(type: string, target: EventTarget, clientX: number, clientY: number): TouchEvent
        {
            const touch = new Touch({ identifier: 1, target, clientX, clientY });

            return new TouchEvent(type, {
                changedTouches: [touch],
                touches: [touch],
                bubbles: true,
                cancelable: true,
            });
        }

        it.each([
            ['touchmove', 'pointermove'],
            ['touchend', 'pointerup'],
        ])('delivers a %s on a canvas to that canvas\'s scene only', async (touchType, event) =>
        {
            const { canvasA, canvasB, sceneA, sceneB } = await setupTouch();
            const hitsA = record(sceneA.graphics, event);
            const hitsB = record(sceneB.graphics, event);

            canvasB.dispatchEvent(touchEvent(touchType, canvasB, 225, 25));

            expect(hitsB).toEqual([[25, 25]]);
            expect(hitsA).toEqual([]);

            canvasA.dispatchEvent(touchEvent(touchType, canvasA, 25, 25));

            expect(hitsA).toEqual([[25, 25]]);
            expect(hitsB).toHaveLength(1);
        });
    });
});
