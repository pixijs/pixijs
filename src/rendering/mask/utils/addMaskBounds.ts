import { Bounds } from '../../../scene/container/bounds/Bounds';
import { getGlobalBounds } from '../../../scene/container/bounds/getGlobalBounds';

import type { Container } from '../../../scene/container/Container';

const tempBounds = new Bounds();

/**
 * @param mask
 * @param bounds
 * @param skipUpdateTransform
 * @param canvasMasks
 * @internal
 */
export function addMaskBounds(mask: Container, bounds: Bounds, skipUpdateTransform: boolean, canvasMasks?: boolean): void
{
    const boundsToMask = tempBounds;

    mask.measurable = true;

    getGlobalBounds(mask, skipUpdateTransform, boundsToMask, canvasMasks);

    bounds.addBoundsMask(boundsToMask);

    mask.measurable = false;
}

