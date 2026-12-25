import { Assets } from '~/assets';
import { BitmapText, Graphics } from '~/scene';

import type { TestScene } from '../../types';
import type { Container } from '~/scene';

export const scene: TestScene = {
    it: 'should align wrapped lines when letterSpacing is set',
    options: {
        width: 400,
    },
    create: async (scene: Container) =>
    {
        await Assets.load('fonts/outfit.woff2');

        const letterSpacing = 16;

        // every line has to end at the guide line (right) or be centered on it (center)
        ([
            { align: 'right', anchor: 1, x: 190 },
            { align: 'center', anchor: 0.5, x: 300 },
        ] as const).forEach(({ align, anchor, x }) =>
        {
            scene.addChild(new Graphics().moveTo(x, 0).lineTo(x, 128).stroke({ width: 1, color: 0xffffff }));

            const text = new BitmapText({
                text: 'letters spaced apart',
                anchor: { x: anchor, y: 0 },
                style: {
                    fontFamily: 'Outfit',
                    fontSize: 24,
                    fill: 'black',
                    align,
                    letterSpacing,
                    wordWrap: true,
                    wordWrapWidth: 190,
                },
            });

            // the spacing after the last letter is part of the width
            text.position.set(x + (letterSpacing * anchor), 15);
            scene.addChild(text);
        });
    },
};
