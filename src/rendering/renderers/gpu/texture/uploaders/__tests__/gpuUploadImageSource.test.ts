import { TextureSource } from '../../../../shared/texture/sources/TextureSource';
import { gpuUploadImageResource } from '../gpuUploadImageSource';

import type { GPU } from '../../../GpuDeviceSystem';

describe('gpuUploadImageResource', () =>
{
    it('should create replacement canvas for HTMLImageElement with willReadFrequently: true', () =>
    {
        const getContextSpy = jest.spyOn(HTMLCanvasElement.prototype, 'getContext');
        const image = new Image();

        image.width = 16;
        image.height = 16;

        const source = new TextureSource({
            resource: image,
            width: 16,
            height: 16,
        });

        const copyExternalImageToTexture = jest.fn();
        const gpu = {
            device: {
                queue: {
                    copyExternalImageToTexture,
                },
            },
        } as unknown as GPU;
        const gpuTexture = {
            width: 16,
            height: 16,
        } as unknown as GPUTexture;

        gpuUploadImageResource.upload(source, gpuTexture, gpu);

        expect(source.resource).not.toBe(image);
        expect(getContextSpy).toHaveBeenCalledWith('2d', { willReadFrequently: true });
        expect(copyExternalImageToTexture).toHaveBeenCalledTimes(1);

        getContextSpy.mockRestore();
    });
});
