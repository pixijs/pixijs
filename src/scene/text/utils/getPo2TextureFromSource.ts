import { type ImageLike } from '../../../environment/ImageLike';
import { TexturePool } from '../../../rendering/renderers/shared/texture/TexturePool';
import { Bounds } from '../../container/bounds/Bounds';

import type { ICanvas } from '../../../environment/canvas/ICanvas';
import type { SCALE_MODE } from '../../../rendering/renderers/shared/texture/const';
import type { Texture } from '../../../rendering/renderers/shared/texture/Texture';

const tempBounds = new Bounds();

/**
 * Takes an image and creates a texture from it, using a power of two or screen sized texture from the texture pool.
 * Remember to return the texture when you don't need it any more!
 * @param image - The image to create a texture from
 * @param width - the frame width of the texture
 * @param height - the frame height of the texture
 * @param resolution - The resolution of the texture
 * @param autoGenerateMipmaps - Whether to generate mipmaps for the texture
 * @param scaleMode - The scale mode of the texture
 * @param skipUpload - Leaves the texture without the image, for a caller that fills it in another way
 * @returns - The texture
 * @internal
 */
export function getPo2TextureFromSource(
    image: ImageLike | HTMLCanvasElement | ICanvas,
    width: number,
    height: number,
    resolution: number,
    autoGenerateMipmaps = false,
    scaleMode?: SCALE_MODE,
    skipUpload = false
): Texture
{
    const bounds = tempBounds;

    bounds.minX = 0;
    bounds.minY = 0;

    // rounding down here can make the texture smaller than the image, which then fails to upload
    bounds.maxX = image.width / resolution;
    bounds.maxY = image.height / resolution;

    const texture = TexturePool.getOptimalTexture({
        width: bounds.width,
        height: bounds.height,
        resolution,
        autoGenerateMipmaps,
        scaleMode,
    });

    texture.source.alphaMode = 'premultiply-alpha-on-upload';

    texture.frame.width = width / resolution;
    texture.frame.height = height / resolution;

    if (!skipUpload)
    {
        texture.source.uploadMethodId = 'image';
        texture.source.resource = image;

        // We want to update the resource on the GPU,
        // but we do not want to resize the texture.
        // calling `texture.source.update` will fit the resource to the texture
        // causing a resize of the texture on the GPU.
        // which is not what we want!
        texture.source.emit('update', texture.source);
    }

    texture.updateUvs();

    return texture;
}
