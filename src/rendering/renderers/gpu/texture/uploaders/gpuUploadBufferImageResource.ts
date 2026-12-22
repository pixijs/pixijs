import { getTexelRangeBoxes } from '../../../shared/texture/utils/getTexelRangeBoxes';
import { getUpdateBox } from '../../../shared/texture/utils/getUpdateBox';

import type { BufferImageSource } from '../../../shared/texture/sources/BufferImageSource';
import type { TexelBox } from '../../../shared/texture/utils/getTexelRangeBoxes';
import type { GPU } from '../../GpuDeviceSystem';
import type { GpuTextureUploader } from './GpuTextureUploader';

const tempBoxes: TexelBox[] = Array.from({ length: 5 }, () => ({
    x: 0, y: 0, z: 0, width: 0, height: 0, depthOrArrayLayers: 0,
}));

/** @internal */
export const gpuUploadBufferImageResource = {

    type: 'image',

    upload(source: BufferImageSource, gpuTexture: GPUTexture, gpu: GPU, originZOverride = 0)
    {
        const resource = source.resource;

        const width = source.pixelWidth | 0;
        const height = source.pixelHeight | 0;
        // a 3D texture's slices or a 2D array's layers
        const depth = source.depthOrArrayLayers;

        const bytesPerPixel = resource.byteLength / (width * height * depth);

        const count = source._updateOptions
            ? getUpdateBox(source._updateOptions, width, height, depth, tempBoxes[0])
            : getTexelRangeBoxes(source._updateStart, source._updateEnd, width, height, depth, tempBoxes);

        for (let i = 0; i < count; i++)
        {
            const box = tempBoxes[i];

            gpu.device.queue.writeTexture(
                { texture: gpuTexture, origin: { x: box.x, y: box.y, z: box.z + originZOverride } },
                resource as ArrayBuffer,
                {
                    offset: ((((box.z * height) + box.y) * width) + box.x) * bytesPerPixel,
                    rowsPerImage: height,
                    bytesPerRow: width * bytesPerPixel,
                },
                {
                    width: box.width,
                    height: box.height,
                    depthOrArrayLayers: box.depthOrArrayLayers,
                }
            );
        }
    }
} as GpuTextureUploader<BufferImageSource>;
