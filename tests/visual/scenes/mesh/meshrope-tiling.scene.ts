import { Texture } from '~/rendering';
import { MeshRope } from '~/scene';

import type { TestScene } from '../../types';
import type { Container } from '~/scene';

export const scene: TestScene = {
    it: 'renders wide and tall rope textures at different scales',
    excludeRenderers: ['canvas'],
    options: { backgroundColor: 0xf5f5f2 },
    create: async (scene: Container) =>
    {
        function addRope(y: number, width: number, height: number, textureScale: number)
        {
            const canvas = document.createElement('canvas');

            canvas.width = width;
            canvas.height = height;

            const context = canvas.getContext('2d')!;
            const size = Math.min(width, height) / 2;

            context.fillStyle = '#12344a';
            context.fillRect(0, 0, width, height);
            context.fillStyle = '#f8bc3d';
            context.fillRect(0, 0, width / 4, height);
            context.fillStyle = '#edffff';
            context.fillRect((width - size) / 2, (height - size) / 2, size, size);

            const texture = Texture.from(canvas, true);

            texture.source.scaleMode = 'nearest';
            scene.addChild(new MeshRope({
                texture,
                textureScale,
                points: [{ x: 0, y }, { x: 128, y }],
            }));
        }

        // The four tiled ropes have two, eight, four and eight yellow stripes.
        addRope(16, 64, 16, 1);
        addRope(44, 16, 32, 1);
        addRope(72, 64, 16, 0.5);
        addRope(92, 16, 16, 1);
        // Stretching still fills the rope with one copy.
        addRope(114, 64, 16, 0);
    },
};
