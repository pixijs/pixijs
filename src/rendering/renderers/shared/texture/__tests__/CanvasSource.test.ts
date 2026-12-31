import { CanvasSource } from '../sources/CanvasSource';
import { TextureSource } from '../sources/TextureSource';
import { Texture } from '../Texture';
import { DOMAdapter } from '~/environment';

describe('getCanvasTexture', () =>
{
    it('should create with default resolution', () =>
    {
        const canvas = DOMAdapter.get().createCanvas(2, 3);
        const texture = new Texture(new CanvasSource({ resource: canvas }));

        expect(texture.source.resource).toEqual(canvas);
        expect(texture.width).toEqual(2);
        expect(texture.height).toEqual(3);
        expect(texture.source.resolution).toEqual(TextureSource.defaultOptions.resolution);
        expect(texture.source.pixelWidth).toEqual(2 * TextureSource.defaultOptions.resolution);
        expect(texture.source.pixelHeight).toEqual(3 * TextureSource.defaultOptions.resolution);
    });

    it('should destroy source if option given', () =>
    {
        const canvas = DOMAdapter.get().createCanvas(2, 3);
        const texture = new Texture(new CanvasSource({ resource: canvas }));

        texture.destroy(true);

        expect(texture.source).toBe(null);
    });

    it('should create with custom resolution', () =>
    {
        const canvas = DOMAdapter.get().createCanvas(2, 3);
        const texture = new Texture(new CanvasSource({ resource: canvas, width: 200, height: 100, resolution: 2 }));

        expect(texture.width).toEqual(200);
        expect(texture.height).toEqual(100);
        expect(texture.source.resolution).toEqual(2);
        expect(texture.source.resource.width).toEqual(400);
        expect(texture.source.resource.height).toEqual(200);

        texture.destroy();
    });

    it('should not resize or clear a drawn canvas wrapped at a fractional resolution', () =>
    {
        const canvas = DOMAdapter.get().createCanvas(61, 61);
        const context = canvas.getContext('2d');

        context.fillStyle = '#ff0000';
        context.fillRect(0, 0, 61, 61);

        const texture = new Texture(new CanvasSource({ resource: canvas, resolution: 1.75 }));

        expect(canvas.width).toEqual(61);
        expect(canvas.height).toEqual(61);
        expect(texture.source.pixelWidth).toEqual(61);
        expect(texture.source.pixelHeight).toEqual(61);
        expect(Array.from(context.getImageData(30, 30, 1, 1).data)).toEqual([255, 0, 0, 255]);

        texture.destroy();
    });

    it('should take the size of the canvas over a default texture size', () =>
    {
        const canvas = DOMAdapter.get().createCanvas(61, 61);
        const context = canvas.getContext('2d');

        context.fillStyle = '#ff0000';
        context.fillRect(0, 0, 61, 61);

        TextureSource.defaultOptions.width = 32;
        TextureSource.defaultOptions.height = 32;

        try
        {
            const texture = new Texture(new CanvasSource({ resource: canvas }));

            expect(canvas.width).toEqual(61);
            expect(canvas.height).toEqual(61);
            expect(Array.from(context.getImageData(30, 30, 1, 1).data)).toEqual([255, 0, 0, 255]);

            texture.destroy();
        }
        finally
        {
            delete TextureSource.defaultOptions.width;
            delete TextureSource.defaultOptions.height;
        }
    });

    it('should manually set width and height', () =>
    {
        const canvas = DOMAdapter.get().createCanvas(2, 3);
        const texture = new Texture(new CanvasSource({ resource: canvas }));
        const spy = jest.fn();

        texture.source.on('resize', spy);
        texture.source.resize(4, 6);

        expect(spy).toHaveBeenCalled();
        expect(texture.source.resource.width).toEqual(4);
        expect(texture.source.resource.height).toEqual(6);

        texture.destroy();
    });
});
