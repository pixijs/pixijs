import { Graphics, GraphicsPath } from '~/scene';

import type { TestScene } from '../../types';
import type { Container } from '~/scene';

export const scene: TestScene = {
    it: 'should transform every shape of a reused GraphicsPath',
    create: async (scene: Container) =>
    {
        // A badge: a rounded rectangle, an ellipse across the top half and a circle in the bottom half
        const badge = () => [
            new GraphicsPath().roundRect(0, 0, 40, 40, 8),
            new GraphicsPath().ellipse(20, 12, 15, 6),
            new GraphicsPath().circle(20, 28, 7),
        ];
        const colors = ['white', 'red', 'navy'];

        const g = new Graphics();

        const draw = () => badge().forEach((path, i) => g.path(path).fill(colors[i]));

        // moved
        g.translateTransform(6, 6);
        draw();

        // scaled
        g.resetTransform().scaleTransform(1.7, 1.2).translateTransform(54, 6);
        draw();

        // rotated
        g.resetTransform().rotateTransform(Math.PI / 6).translateTransform(40, 62);
        draw();

        scene.addChild(g);
    },
};
