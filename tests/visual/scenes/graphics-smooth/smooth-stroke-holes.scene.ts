import { GraphicsPath, SmoothGraphics } from '~/scene';

import type { TestScene } from '../../types';
import type { Container } from '~/scene';

export const scene: TestScene = {
    it: 'should stroke the outline of every hole',
    excludeRenderers: ['canvas'],
    create: async (scene: Container) =>
    {
        // a chair with a gap in its back, filled and stroked
        const chair = new SmoothGraphics()
            .path(new GraphicsPath('M10 8H54V62H46V50H18V62H10Z'))
            .fill('gold')
            .rect(20, 18, 24, 18)
            .cut()
            .path(new GraphicsPath('M10 8H54V62H46V50H18V62H10Z M20 18V36H44V18Z', true))
            .stroke({ color: 'black', width: 3 });

        // a ring, only stroked
        const ring = new SmoothGraphics().svg(`<svg>
            <path
                d="M94 9A26 26 0 0 1 94 61A26 26 0 0 1 94 9Z M94 23A12 12 0 0 0 94 47A12 12 0 0 0 94 23Z"
                fill="none" stroke="white" stroke-width="3"
            />
        </svg>`);

        // more than one hole, only stroked
        const holes = new SmoothGraphics().svg(`<svg>
            <path
                d="M8 72H120V120H8Z M18 82V110H42V82Z M64 82L50 110H78Z M98 84A12 12 0 0 0 98 108A12 12 0 0 0 98 84Z"
                fill="none" stroke="white" stroke-width="3"
            />
        </svg>`);

        scene.addChild(chair, ring, holes);
    },
};
