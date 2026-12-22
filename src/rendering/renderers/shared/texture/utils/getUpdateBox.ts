import type { TextureUpdateOptions } from '../sources/TextureSource';
import type { TexelBox } from './getTexelRangeBoxes';

/**
 * Turns the options of a {@link TextureSource#update} call into the box of texels to upload: fills in the defaults,
 * rounds outwards to whole texels so no change is cut off, and clamps to the texture.
 * @param options - the options passed to `update`, or null for a whole 2D texture
 * @param width - texture width in texels
 * @param height - texture height in texels
 * @param depthOrArrayLayers - slices of a 3D texture or layers of a 2D array, 1 for a 2D texture
 * @param out - the box to write into
 * @returns the number of boxes to upload: 1, or 0 when the options cover no texel
 * @internal
 */
export function getUpdateBox(
    options: TextureUpdateOptions | null,
    width: number,
    height: number,
    depthOrArrayLayers: number,
    out: TexelBox
): number
{
    const x = options?.x ?? 0;
    const y = options?.y ?? 0;
    const z = options?.layer ?? 0;

    out.x = Math.max(0, Math.floor(x));
    out.y = Math.max(0, Math.floor(y));
    out.z = Math.max(0, Math.floor(z));
    out.width = Math.min(width, Math.ceil(x + (options?.width ?? Infinity))) - out.x;
    out.height = Math.min(height, Math.ceil(y + (options?.height ?? Infinity))) - out.y;
    out.depthOrArrayLayers = Math.min(depthOrArrayLayers, Math.ceil(z + (options?.depth ?? 1))) - out.z;

    return out.width > 0 && out.height > 0 && out.depthOrArrayLayers > 0 ? 1 : 0;
}
