import { Graphics } from '~/scene';

import type { TestScene } from '../../types';
import type { Container } from '~/scene';

export const scene: TestScene = {
    it: 'should stroke the outline of every hole',
    create: async (scene: Container) =>
    {
        // a chair with a gap in its back, filled and stroked
        const chair = new Graphics().svg(`<svg>
            <path d="M10 8H54V62H46V50H18V62H10Z M20 18V36H44V18Z" fill="gold" stroke="black" stroke-width="3"/>
        </svg>`);

        // a ring, only stroked
        const ring = new Graphics().svg(`<svg>
            <path
                d="M94 9A26 26 0 0 1 94 61A26 26 0 0 1 94 9Z M94 23A12 12 0 0 0 94 47A12 12 0 0 0 94 23Z"
                fill="none" stroke="white" stroke-width="3"
            />
        </svg>`);

        // more than one hole, filled and stroked
        const holes = new Graphics().svg(`<svg>
            <path
                d="M8 72H120V120H8Z M18 82V110H42V82Z M64 82L50 110H78Z M98 84A12 12 0 0 0 98 108A12 12 0 0 0 98 84Z"
                fill="crimson" stroke="white" stroke-width="3"
            />
        </svg>`);

        scene.addChild(chair, ring, holes);
    },
};
