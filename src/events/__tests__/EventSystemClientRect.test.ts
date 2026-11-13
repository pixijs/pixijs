import '~/scene/graphics/init';
import '../init';
import { getWebGLRenderer } from '@test-utils';
import { Point } from '~/maths';
import { Container, Graphics } from '~/scene';

function createScene()
{
    const stage = new Container();
    const graphics = stage.addChild(
        new Graphics()
            .rect(0, 0, 100, 100)
            .fill(0xFFFFFF)
    );

    graphics.eventMode = 'static';

    return { stage, graphics };
}

function pointerEvent(type: string, clientX: number, clientY: number)
{
    return new PointerEvent(type, {
        clientX,
        clientY,
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true,
        bubbles: true,
    });
}

const attachedCanvases: HTMLCanvasElement[] = [];

function attach(canvas: HTMLCanvasElement)
{
    canvas.style.cssText = 'position: fixed; left: 0px; top: 0px; width: 100px; height: 100px;';
    document.body.appendChild(canvas);
    attachedCanvases.push(canvas);
}

afterEach(() =>
{
    attachedCanvases.forEach((canvas) => canvas.remove());
    attachedCanvases.length = 0;
});

describe('EventSystem main canvas client rect', () =>
{
    it('maps against the main canvas position after it moves under a resting pointer', async () =>
    {
        const renderer = await getWebGLRenderer();
        const canvas = renderer.canvas as HTMLCanvasElement;
        const { stage, graphics } = createScene();

        attach(canvas);
        renderer.render(stage);

        const move = jest.fn();

        graphics.on('pointermove', (e) => move(e.global.x));

        canvas.dispatchEvent(pointerEvent('pointerover', 40, 10));
        document.dispatchEvent(pointerEvent('pointermove', 40, 10));

        // a layout shift with no scroll or resize event, while the pointer stays over the canvas
        canvas.style.left = '30px';

        document.dispatchEvent(pointerEvent('pointermove', 40, 10));

        expect(move.mock.calls).toEqual([[40], [10]]);

        renderer.destroy();
    });

    it('measures the main canvas on every mapPositionToPoint call', async () =>
    {
        const renderer = await getWebGLRenderer();
        const canvas = renderer.canvas as HTMLCanvasElement;
        const point = new Point();

        attach(canvas);

        renderer.events.mapPositionToPoint(point, 40, 10);
        expect(point.x).toBe(40);

        canvas.style.left = '30px';

        renderer.events.mapPositionToPoint(point, 40, 10);
        expect(point.x).toBe(10);

        renderer.destroy();
    });
});
