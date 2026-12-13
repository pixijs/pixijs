import { gpuUploadImageResource } from '../gpuUploadImageSource';

describe('gpuUploadImageResource', () =>
{
    it('should convert images onto a willReadFrequently canvas', async () =>
    {
        // The converted canvas replaces the image as the texture source and is
        // re-uploaded after a GPU context restore, so it must survive a GPU
        // process crash with its contents intact.
        const image = new Image();

        image.src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8'
            + 'Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=';
        await image.decode();
        const source = {
            resource: image,
            resourceWidth: 4,
            resourceHeight: 4,
            pixelWidth: 4,
            pixelHeight: 4,
            alphaMode: 'premultiply-alpha-on-upload',
        };
        const copyExternalImageToTexture = jest.fn();
        const gpu = { device: { queue: { copyExternalImageToTexture } } };
        const spy = jest.spyOn(HTMLCanvasElement.prototype, 'getContext');

        try
        {
            gpuUploadImageResource.upload(source as never, { width: 4, height: 4 } as never, gpu as never);

            expect(spy).toHaveBeenCalledWith('2d', { willReadFrequently: true });
            expect(source.resource).toBeInstanceOf(HTMLCanvasElement);
            expect(copyExternalImageToTexture).toHaveBeenCalled();
        }
        finally
        {
            spy.mockRestore();
        }
    });
});
