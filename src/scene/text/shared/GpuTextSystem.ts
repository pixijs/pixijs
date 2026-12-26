import { ExtensionType } from '../../../extensions/Extensions';
import { RendererType } from '../../../rendering/renderers/types';
import { isChromium } from '../../../utils/browser/isChromium';
import { GpuTextUploadBatch } from '../gpu/GpuTextUploadBatch';
import { AbstractTextSystem } from './AbstractTextSystem';

import type { WebGPURenderer } from '../../../rendering/renderers/gpu/WebGPURenderer';
import type { Renderer } from '../../../rendering/renderers/types';

/**
 * System plugin to the renderer to manage canvas text for GPU renderers.
 * @category rendering
 * @advanced
 */
export class CanvasTextSystem extends AbstractTextSystem
{
    /** @ignore */
    public static extension = {
        type: [
            ExtensionType.WebGLSystem,
            ExtensionType.WebGPUSystem,
        ],
        name: 'canvasText',
    } as const;

    constructor(renderer: Renderer)
    {
        super(renderer, false);

        // in WebKit a canvas copy costs by area, so the large staging canvas is slower there
        if (renderer.type === RendererType.WEBGPU && isChromium())
        {
            this._uploadBatch = new GpuTextUploadBatch(renderer as WebGPURenderer);
        }
    }
}
