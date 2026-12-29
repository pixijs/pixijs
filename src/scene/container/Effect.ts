import type { Point } from '../../maths/point/Point';
import type { PointData } from '../../maths/point/PointData';
import type { Renderer } from '../../rendering/renderers/types';
import type { Bounds } from './bounds/Bounds';
import type { Container } from './Container';

/**
 * An effect that can be applied to a container. This is used to create effects such as filters/masks etc.
 * @category rendering
 * @advanced
 */
export interface Effect
{
    pipe: string
    priority: number
    addBounds?(bounds: Bounds, skipUpdateTransform?: boolean, canvasMasks?: boolean): void
    addLocalBounds?(bounds: Bounds, localRoot: Container, canvasMasks?: boolean): void
    containsPoint?(
        point: PointData,
        hitTestFn: (container: Container, point: Point) => boolean,
        renderer?: Renderer
    ): boolean
    destroy(): void
}

/**
 * The constructor for an Effect.
 * It is used to create instances of effects that can be applied to containers.
 * @param options - The options for the effect.
 * @returns A new instance of the effect.
 * @category rendering
 * @advanced
 */
export interface EffectConstructor
{
    new(options?: any): Effect
    test?(options: any): boolean
}
