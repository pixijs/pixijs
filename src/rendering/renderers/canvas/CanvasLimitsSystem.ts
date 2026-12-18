import { ExtensionType } from '../../../extensions/Extensions';

import type { System } from '../shared/system/System';

/**
 * Basic limits for CanvasRenderer.
 * @category rendering
 * @advanced
 */
export class CanvasLimitsSystem implements System
{
    /** @ignore */
    public static extension = {
        type: [
            ExtensionType.CanvasSystem,
        ],
        name: 'limits',
    } as const;

    public maxTextures = 16;
    public maxBatchableTextures = 16;
    /** The canvas renderer has no GPU texture size limit */
    public maxTextureSize = Infinity;
    public maxUniformBindings = 0;
    /** Always 0, since the canvas renderer has no uniform buffers */
    public minUniformBufferOffsetAlignment = 0;

    public init(): void
    {
        // fixed limits for canvas
    }
}
