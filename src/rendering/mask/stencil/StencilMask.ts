import { ExtensionType } from '../../../extensions/Extensions';
import { Point } from '../../../maths/point/Point';
import { Triangle } from '../../../maths/shapes/Triangle';
import { Container } from '../../../scene/container/Container';
import { Graphics } from '../../../scene/graphics/shared/Graphics';
import { RendererType } from '../../renderers/types';
import { addMaskBounds } from '../utils/addMaskBounds';
import { addMaskLocalBounds } from '../utils/addMaskLocalBounds';

import type { ExtensionMetadata } from '../../../extensions/Extensions';
import type { Bounds } from '../../../scene/container/bounds/Bounds';
import type { Effect } from '../../../scene/container/Effect';
import type { PoolItem } from '../../../utils/pool/Pool';
import type { Renderer } from '../../renderers/types';

const samples = [new Point(), new Point(), new Point(), new Point(), new Point()];
const allSamples = (1 << samples.length) - 1;
const triangle = new Triangle();

/**
 * A mask that uses the stencil buffer to clip the rendering of a container.
 * This is useful for complex masks that cannot be achieved with simple shapes.
 * It is more performant than using a `Graphics` mask, but requires WebGL support.
 * It is also useful for masking with `Container` objects that have complex shapes.
 * @category rendering
 * @advanced
 */
export class StencilMask implements Effect, PoolItem
{
    public static extension: ExtensionMetadata = ExtensionType.MaskEffect;

    public priority = 0;
    public mask: Container;
    public inverse = false;
    public pipe = 'stencilMask';

    constructor(options: {mask: Container})
    {
        if (options?.mask)
        {
            this.init(options.mask);
        }
    }

    public init(mask: Container): void
    {
        this.mask = mask;
        this.mask.includeInBuild = false;
        this.mask.measurable = false;
    }

    public reset()
    {
        this.inverse = false;
        if (this.mask === null) return;
        this.mask.measurable = true;
        this.mask.includeInBuild = true;
        this.mask = null;
    }

    public addBounds(bounds: Bounds, skipUpdateTransform: boolean, canvasMasks?: boolean): void
    {
        if (!this.inverse || canvasMasks !== false)
        {
            addMaskBounds(this.mask, bounds, skipUpdateTransform, canvasMasks);
        }
    }

    public addLocalBounds(bounds: Bounds, localRoot: Container, canvasMasks?: boolean): void
    {
        if (!this.inverse || canvasMasks !== false)
        {
            addMaskLocalBounds(this.mask, bounds, localRoot, canvasMasks);
        }
    }

    public containsPoint(
        point: Point,
        hitTestFn: (container: Container, point: Point) => boolean,
        renderer?: Renderer
    ): boolean
    {
        if (this.inverse && (renderer?.type === RendererType.WEBGL || renderer?.type === RendererType.WEBGPU)
            && this.mask instanceof Graphics && !this.mask.hitArea && !renderer._roundPixels)
        {
            const coverage = this._hitTestGraphics(this.mask, point, renderer.uid, 1 / (16 * renderer.resolution));

            if (coverage === 0) return true;
            if (coverage === allSamples) return false;
        }

        return hitTestFn(this.mask, point);
    }

    private _hitTestGraphics(mask: Container, point: Point, rendererUid: number, tolerance: number): number | undefined
    {
        if (mask.globalDisplayStatus < 0b111 || mask.parentRenderLayer) return 0;
        if (!(mask instanceof Graphics) || mask.renderPipeId !== 'graphics' || mask.hitArea
            || mask.renderGroup || mask.effects.length || mask._roundPixels) return undefined;

        const context = mask.context;
        const data = context._gpuData[rendererUid];

        // The rendered triangles account for tessellation, transforms and stroke joins.
        if (context.instructions.length && (!data || context.dirty || context.customShader
            || context.instructions.some(({ action }) => action === 'texture')
            || data.batches.some(({ topology }) => topology === 'line-list'))) return undefined;

        let coverage = 0;

        if (data?.geometryData.indices.length)
        {
            // Keep forward hits near rasterized edges, where subpixel coverage can vary.
            const transform = mask.worldTransform;
            const { x, y } = point;
            const determinant = (transform.a * transform.d) - (transform.b * transform.c);

            if (determinant === 0) return 0;

            transform.applyInverse(point, samples[0]);
            transform.applyInverse(samples[1].set(x - tolerance, y - tolerance), samples[1]);
            transform.applyInverse(samples[2].set(x + tolerance, y - tolerance), samples[2]);
            transform.applyInverse(samples[3].set(x + tolerance, y + tolerance), samples[3]);
            transform.applyInverse(samples[4].set(x - tolerance, y + tolerance), samples[4]);

            const { vertices, indices } = data.geometryData;

            for (let i = 0; coverage !== allSamples && i < indices.length; i += 3)
            {
                const a = indices[i] * 2;
                const b = indices[i + 1] * 2;
                const c = indices[i + 2] * 2;

                triangle.x = vertices[a];
                triangle.y = vertices[a + 1];
                triangle.x2 = vertices[b];
                triangle.y2 = vertices[b + 1];
                triangle.x3 = vertices[c];
                triangle.y3 = vertices[c + 1];

                const area = ((triangle.x2 - triangle.x) * (triangle.y3 - triangle.y))
                    - ((triangle.x3 - triangle.x) * (triangle.y2 - triangle.y));

                if (area === 0) continue;

                const minX = Math.min(triangle.x, triangle.x2, triangle.x3);
                const maxX = Math.max(triangle.x, triangle.x2, triangle.x3);
                const minY = Math.min(triangle.y, triangle.y2, triangle.y3);
                const maxY = Math.max(triangle.y, triangle.y2, triangle.y3);

                for (let j = 0; j < samples.length; j++)
                {
                    const sample = samples[j];

                    if (!(coverage & (1 << j)) && sample.x >= minX && sample.x <= maxX
                        && sample.y >= minY && sample.y <= maxY && triangle.contains(sample.x, sample.y))
                    {
                        coverage |= 1 << j;
                    }
                }
            }
        }

        for (const child of mask.children)
        {
            if (!child.includeInBuild) continue;

            const childCoverage = this._hitTestGraphics(child, point, rendererUid, tolerance);

            if (childCoverage === undefined) return undefined;
            coverage |= childCoverage;
        }

        return coverage;
    }

    public destroy(): void
    {
        this.reset();
    }

    public static test(mask: any): boolean
    {
        return mask instanceof Container;
    }
}
