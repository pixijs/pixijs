import { gpuUploadImageResource } from './gpuUploadImageSource';

import type { VideoSource } from '../../../shared/texture/sources/VideoSource';
import type { GPU } from '../../GpuDeviceSystem';
import type { GpuTextureUploader } from './GpuTextureUploader';

/** @internal */
export const gpuUploadVideoResource = {

    type: 'video',

    upload(
        source: VideoSource,
        gpuTexture: GPUTexture,
        gpu: GPU,
        originZOverride?: number,
        colorSpace?: PredefinedColorSpace
    )
    {
        gpuUploadImageResource.upload(source, gpuTexture, gpu, originZOverride, colorSpace);
    }
} as GpuTextureUploader<VideoSource>;

