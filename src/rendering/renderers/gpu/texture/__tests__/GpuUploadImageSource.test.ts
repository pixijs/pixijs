import { ImageSource } from '../../../shared/texture/sources/ImageSource';
import { gpuUploadImageResource } from '../uploaders/gpuUploadImageSource';

import type { GPU } from '../../GpuDeviceSystem';

describe('WebGPU image uploads', () =>
{
    it('uploads the full image when its element dimensions are smaller', async () =>
    {
        const original = document.createElement('canvas');

        original.width = 4;
        original.height = 2;

        const context = original.getContext('2d');

        context.fillStyle = '#f00';
        context.fillRect(0, 0, 2, 2);
        context.fillStyle = '#00f';
        context.fillRect(2, 0, 2, 2);

        const image = new Image(2, 1);

        image.src = original.toDataURL();
        await image.decode();

        const source = new ImageSource({ resource: image });
        const texture = { width: 4, height: 2 } as GPUTexture;
        const copyExternalImageToTexture = jest.fn();
        const gpu = { device: { queue: { copyExternalImageToTexture } } } as unknown as GPU;

        gpuUploadImageResource.upload(source, texture, gpu);
        gpuUploadImageResource.upload(source, texture, gpu);

        const canvas = source.resource as HTMLCanvasElement;

        expect(canvas).toBeInstanceOf(HTMLCanvasElement);
        expect([canvas.width, canvas.height]).toEqual([4, 2]);
        expect(Array.from(canvas.getContext('2d').getImageData(3, 1, 1, 1).data)).toEqual([0, 0, 255, 255]);
        expect(copyExternalImageToTexture).toHaveBeenCalledTimes(2);

        for (const [input, , size] of copyExternalImageToTexture.mock.calls)
        {
            expect(input.source).toBe(canvas);
            expect(size).toEqual({ width: 4, height: 2 });
        }
    });
});
