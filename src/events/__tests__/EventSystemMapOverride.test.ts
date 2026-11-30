import '~/scene/graphics/init';
import '../init';
import { getWebGLRenderer } from '@test-utils';
import { Container, Graphics } from '~/scene';

import type { PointData } from '~/maths';

describe('EventSystem mapPositionToPoint override', () =>
{
    // an app that maps for a CSS-rotated canvas replaces the method; events must use it
    async function setup()
    {
        const renderer = await getWebGLRenderer();
        const canvas = renderer.canvas as HTMLCanvasElement;
        const stage = new Container();
        const graphics = stage.addChild(new Graphics().rect(0, 0, 10, 10).fill(0xFFFFFF));

        graphics.eventMode = 'static';
        canvas.style.cssText = 'position: fixed; left: 0px; top: 0px; width: 100px; height: 100px;';
        document.body.appendChild(canvas);
        renderer.render(stage);

        renderer.events.mapPositionToPoint = (point: PointData) =>
        {
            point.x = 5;
            point.y = 5;
        };

        return { renderer, canvas, graphics };
    }

    it('maps pointer events through a replaced mapPositionToPoint', async () =>
    {
        const { renderer, canvas, graphics } = await setup();
        const down = jest.fn();

        graphics.on('pointerdown', (e) => down(e.global.x, e.global.y));

        canvas.dispatchEvent(new PointerEvent('pointerdown', {
            clientX: 80, clientY: 80, pointerId: 1, pointerType: 'mouse', isPrimary: true, bubbles: true,
        }));

        expect(down.mock.calls).toEqual([[5, 5]]);

        renderer.destroy();
        canvas.remove();
    });

    it('maps wheel events through a replaced mapPositionToPoint', async () =>
    {
        const { renderer, canvas, graphics } = await setup();
        const wheel = jest.fn();

        graphics.on('wheel', (e) => wheel(e.global.x, e.global.y));

        canvas.dispatchEvent(new WheelEvent('wheel', { clientX: 80, clientY: 80, deltaY: 10, bubbles: true }));

        expect(wheel.mock.calls).toEqual([[5, 5]]);

        renderer.destroy();
        canvas.remove();
    });
});
