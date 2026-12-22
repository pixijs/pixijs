/**
 * A box of texels to upload: its first texel and its size, in texels and layers.
 * @internal
 */
export interface TexelBox
{
    x: number;
    y: number;
    z: number;
    width: number;
    height: number;
    depthOrArrayLayers: number;
}

/**
 * Splits a linear texel range of a row-major texture into at most five boxes: the partial first
 * row, whole rows to the end of its layer, whole layers, whole rows of the last layer, and the
 * partial last row. Each box is contiguous in the source data, so the uploader copies it straight
 * from the flat array without row-length or image-height unpack state. That keeps the split valid
 * on WebGL1, WebGL2 and WebGPU.
 *
 * Texel `i` sits at `x = i % width`, `y = floor(i / width) % height`, `z = floor(i / (width * height))`,
 * where `z` is the slice of a 3D texture or the layer of a 2D array. A 2D texture is one layer, so it
 * gets at most three boxes.
 *
 * The function clamps the range to the texture, so `end = Infinity` runs to the last texel.
 * @param start - index of the first texel in the range
 * @param end - index one past the last texel in the range (exclusive, like `TypedArray.subarray`)
 * @param width - texture width in texels
 * @param height - texture height in texels
 * @param depthOrArrayLayers - slices of a 3D texture or layers of a 2D array, 1 for a 2D texture
 * @param out - at least five boxes to write into
 * @returns the number of boxes written to `out` (0 to 5)
 * @internal
 */
export function getTexelRangeBoxes(
    start: number,
    end: number,
    width: number,
    height: number,
    depthOrArrayLayers: number,
    out: TexelBox[]
): number
{
    const layerSize = width * height;
    let i = Math.max(0, start);
    let count = 0;

    end = Math.min(end, layerSize * depthOrArrayLayers);

    // each box is the largest that starts at i: the rest of a row, then whole rows up to the end of
    // the layer, then whole layers
    while (i < end)
    {
        const box = out[count++];
        const remaining = end - i;

        box.x = i % width;
        box.y = Math.floor(i / width) % height;
        box.z = Math.floor(i / layerSize);
        box.width = width;
        box.height = 1;
        box.depthOrArrayLayers = 1;

        if (box.x > 0 || remaining < width)
        {
            box.width = Math.min(width - box.x, remaining);
        }
        else if (box.y > 0 || remaining < layerSize)
        {
            box.height = Math.min(height - box.y, Math.floor(remaining / width));
        }
        else
        {
            box.height = height;
            box.depthOrArrayLayers = Math.floor(remaining / layerSize);
        }

        i += box.width * box.height * box.depthOrArrayLayers;
    }

    return count;
}
