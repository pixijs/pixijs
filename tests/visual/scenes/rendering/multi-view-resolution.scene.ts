import { Texture } from '~/rendering';
import { Graphics, Sprite } from '~/scene';

import type { TestScene } from '../../types';
import type { Renderer } from '~/rendering';
import type { Container } from '~/scene';

function createCanvas(size: number): HTMLCanvasElement
{
    const canvas = document.createElement('canvas');

    canvas.width = canvas.height = size;

    return canvas;
}

// A 64px view at resolution 1 and a 32px view at resolution 2 each draw a circle and a corner square laid
// out in their own CSS pixels. Both canvases are 64x64 pixels, so the right copy must match the left in
// another colour. A view that ignored its resolution would draw its shapes at a quarter of the size, in
// the top-left corner.
export const scene: TestScene = {
    it: 'should render an added view at its own resolution',
    options: {
        multiView: true,
        width: 128,
        height: 128,
    },
    excludeRenderers: ['canvas'],
    create: async (scene: Container, renderer: Renderer) =>
    {
        const canvasA = createCanvas(64);
        const canvasB = createCanvas(32);

        renderer.addView({ canvas: canvasA, resolution: 1 });
        renderer.addView({ canvas: canvasB, resolution: 2 });

        // the white square marks the top-left corner, so a flipped copy shows too
        const sceneA = new Graphics().circle(32, 32, 24).fill(0xff0000).rect(4, 4, 12, 12)
            .fill(0xffffff);
        const sceneB = new Graphics().circle(16, 16, 12).fill(0x0000ff).rect(2, 2, 6, 6)
            .fill(0xffffff);

        renderer.render({ container: sceneA, target: canvasA, clearColor: 0x333333 });
        renderer.render({ container: sceneB, target: canvasB, clearColor: 0x333333 });

        // let the targets present before sampling them back into textures
        await new Promise((resolve) => requestAnimationFrame(resolve));

        const spriteA = new Sprite(Texture.from(canvasA));
        const spriteB = new Sprite(Texture.from(canvasB));

        spriteA.position.set(0, 32);
        spriteB.position.set(64, 32);

        scene.addChild(spriteA);
        scene.addChild(spriteB);
    },
};
