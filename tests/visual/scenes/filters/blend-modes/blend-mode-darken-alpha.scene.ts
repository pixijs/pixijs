import '~/advanced-blend-modes/init';
import { BufferImageSource, RenderTexture, Texture } from '~/rendering';
import { Container, Graphics, Sprite } from '~/scene';

import type { TestScene } from '../../../types';

export const scene: TestScene = {
    excludeRenderers: ['canvas'],
    it: 'should Darken translucent sprites over opaque, translucent and transparent pixels',
    options: {
        backgroundColor: 0x26324a,
        useBackBuffer: true,
    },
    create: async (scene, renderer) =>
    {
        const container = new Container();
        const target = RenderTexture.create({ width: 128, height: 128 });

        // The upper band is opaque, the lower is half-transparent, and the rest is clear.
        container.addChild(new Graphics()
            .rect(0, 24, 128, 32).fill(0xf0d48c)
            .rect(0, 56, 128, 32)
            .fill({ color: 0xf0d48c, alpha: 0.5 }));

        // Show the same half-transparent texel and its clear neighbor in both alpha modes.
        const inputs = [
            { x: 16, alphaMode: 'premultiplied-alpha', texels: [124, 112, 96, 128, 0, 0, 0, 0] },
            { x: 72, alphaMode: 'no-premultiply-alpha', texels: [248, 224, 192, 128, 248, 224, 192, 0] },
        ] as const;

        for (const { x, alphaMode, texels } of inputs)
        {
            const source = new BufferImageSource({
                resource: new Uint8Array(texels),
                width: 2,
                height: 1,
                format: 'rgba8unorm',
                scaleMode: 'nearest',
                alphaMode,
            });
            const sprite = new Sprite({ texture: new Texture({ source }), x, y: 16, width: 40, height: 96 });

            sprite.blendMode = 'darken';
            container.addChild(sprite);
        }

        renderer.render({ container, target, clear: true, clearColor: [0, 0, 0, 0] });

        scene.addChild(new Sprite(target));
    },
};
