import {
    attachCanvas,
    cleanupAfterEach,
    getWebGLRenderer,
    pointerEvent,
    setupMultiViewRenderer,
    trackForCleanup,
} from '@test-utils';
import { Point } from '~/maths';
import { Container, Graphics } from '~/scene';

import type { FederatedPointerEvent } from '../FederatedPointerEvent';
import type { CanvasViewOptions } from '~/rendering';

/**
 * A stage with an interactive square of the given size at its origin
 * @param size - the width and height of the square
 */
function createScene(size: number): { stage: Container; graphics: Graphics }
{
    const stage = new Container();
    const graphics = stage.addChild(new Graphics().rect(0, 0, size, size).fill(0xFFFFFF));

    graphics.eventMode = 'static';

    return { stage, graphics };
}

/**
 * Records the global position of every pointermove a target receives
 * @param target - the object to listen on
 */
function recordMoves(target: Container): number[][]
{
    const points: number[][] = [];

    target.on('pointermove', (e: FederatedPointerEvent) => points.push([e.global.x, e.global.y]));

    return points;
}

/**
 * Moves the pointer to a client position; the browser reports moves to the document
 * @param clientX - the client x to move to
 * @param clientY - the client y to move to
 */
function move(clientX: number, clientY: number): void
{
    document.dispatchEvent(pointerEvent('pointermove', { clientX, clientY }));
}

describe('EventSystem client rect', () =>
{
    cleanupAfterEach();

    describe('main canvas', () =>
    {
        async function setupMain()
        {
            const renderer = trackForCleanup(await getWebGLRenderer());
            const canvas = attachCanvas(renderer.canvas as HTMLCanvasElement);

            return { renderer, canvas };
        }

        it('maps against the main canvas position after it moves under a resting pointer', async () =>
        {
            const { renderer, canvas } = await setupMain();
            const { stage, graphics } = createScene(100);
            const moves = recordMoves(graphics);

            renderer.render(stage);

            canvas.dispatchEvent(pointerEvent('pointerover', { clientX: 40, clientY: 10 }));
            move(40, 10);

            // a layout shift with no scroll or resize event, while the pointer stays over the canvas
            canvas.style.left = '30px';

            move(40, 10);

            expect(moves).toEqual([[40, 10], [10, 10]]);
        });

        it('measures the main canvas on every mapPositionToPoint call', async () =>
        {
            const { renderer, canvas } = await setupMain();
            const point = new Point();

            renderer.events.mapPositionToPoint(point, 40, 10);
            expect(point.x).toBe(40);

            canvas.style.left = '30px';

            renderer.events.mapPositionToPoint(point, 40, 10);
            expect(point.x).toBe(10);
        });
    });

    describe('added canvas', () =>
    {
        // the added canvas sits at client (200, 0), 100x100, showing a 50x50 square
        async function setupAdded(viewOptions: Omit<CanvasViewOptions, 'canvas'> = {})
        {
            const { renderer, canvases } = await setupMultiViewRenderer({ viewOptions });
            const canvas = canvases[1];
            const { stage, graphics } = createScene(50);

            renderer.render({ container: stage, target: canvas });

            return { renderer, canvas, stage, graphics };
        }

        it('measures an added canvas once across moves and a pointerleave, and again after a scroll or resize',
            async () =>
            {
                const { canvas } = await setupAdded();
                const measure = jest.spyOn(canvas, 'getBoundingClientRect');

                move(25, 25);
                move(30, 30);
                move(225, 40);

                expect(measure).toHaveBeenCalledTimes(1);

                // only entering the canvas re-measures, so leaving it keeps the cache
                canvas.dispatchEvent(pointerEvent('pointerleave', { clientX: 225, clientY: 40 }));
                move(230, 30);

                expect(measure).toHaveBeenCalledTimes(1);

                window.dispatchEvent(new Event('scroll'));
                move(35, 35);

                expect(measure).toHaveBeenCalledTimes(2);

                window.dispatchEvent(new Event('resize'));
                move(40, 40);

                expect(measure).toHaveBeenCalledTimes(3);
            });

        type Invalidate = (setup: Awaited<ReturnType<typeof setupAdded>>) => void;

        const enterAt265: Invalidate = ({ canvas }) =>
            canvas.dispatchEvent(pointerEvent('pointerover', { clientX: 265, clientY: 25 }));

        it.each<[string, Omit<CanvasViewOptions, 'canvas'>, Invalidate]>([
            ['a pointer enters it', {}, enterAt265],
            ['a pointer enters it with click events off', { eventFeatures: { click: false } }, enterAt265],
            ['a render to it', {}, ({ renderer, canvas, stage }) => renderer.render({ container: stage, target: canvas })],
            ['a page scroll', {}, () => window.dispatchEvent(new Event('scroll'))],
            ['a window resize', {}, () => window.dispatchEvent(new Event('resize'))],
        ])('maps against an added canvas that CSS moved, after %s', async (_label, viewOptions, invalidate) =>
        {
            const setup = await setupAdded(viewOptions);
            const moves = recordMoves(setup.graphics);

            move(225, 25);

            // a layout shift that fires no scroll or resize event leaves the cached rect stale
            setup.canvas.style.left = '240px';
            invalidate(setup);

            // client (265, 25) is local (25, 25) only if the rect was measured again
            move(265, 25);

            expect(moves).toEqual([[25, 25], [25, 25]]);
        });

        it('maps a pointerdown on an added canvas that CSS moved', async () =>
        {
            const { canvas, graphics } = await setupAdded();
            const presses: number[][] = [];

            graphics.on('pointerdown', (e: FederatedPointerEvent) => presses.push([e.global.x, e.global.y]));

            move(225, 25);
            canvas.style.left = '240px';

            // the press itself must map against the live rect, not the one cached by the move
            canvas.dispatchEvent(pointerEvent('pointerdown', { clientX: 265, clientY: 25 }));

            expect(presses).toEqual([[25, 25]]);
        });
    });
});
