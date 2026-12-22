import { ExtensionType } from '../../../../../extensions/Extensions';
import { isIntegerFormat } from '../utils/isIntegerFormat';
import { TextureSource } from './TextureSource';

import type { ExtensionMetadata } from '../../../../../extensions/Extensions';
import type { TypedArray } from '../../buffer/Buffer';
import type { TextureShapeOptions, TextureSourceOptions, TextureUpdateOptions } from './TextureSource';

/**
 * Options for creating a BufferImageSource.
 * @category rendering
 * @advanced
 */
export interface BufferSourceOptions extends TextureSourceOptions<TypedArray | ArrayBuffer>
{
    width: number;
    height: number;
}

/**
 * A texture source that uses a TypedArray or ArrayBuffer as its resource
 *
 * Without a `format`, the array type picks it: `Float32Array` gives `rgba32float`,
 * 32-bit integer arrays give `rgba32uint`, 16-bit integer arrays give `rgba16uint`, anything else `bgra8unorm`.
 * Integer formats default to `alphaMode: 'no-premultiply-alpha'`, since integer data can't be
 * premultiplied on upload; an explicit `alphaMode` still wins.
 *
 * A 2D `BufferImageSource` defaults to `alphaMode: 'premultiply-alpha-on-upload'` unless its format is an integer
 * one. WebGL then multiplies each texel's red, green and blue by its alpha as it uploads; WebGPU uploads the bytes
 * unchanged. So texels with alpha other than 1 differ: straight color draws brighter on WebGPU, and a data texel
 * such as `[3, 7, 11, 0]` reaches a WebGL shader as zeros. PixiJS accepts this mismatch rather than slow those
 * uploads on WebGPU. Set `alphaMode` to describe your bytes and both renderers match: `'no-premultiply-alpha'` for
 * data, and `'premultiplied-alpha'` for color whose red, green and blue are already multiplied by alpha.
 * Premultiply straight color yourself before you upload it, so scaled and faded objects blend correctly.
 *
 * Pass `depth` for a 3D texture, or `arrayLayerCount` for a 2D array. The buffer holds the slices (or layers)
 * one after another, each in row-major order, so texel `(x, y, z)` sits at index
 * `x + (y * width) + (z * width * height)`.
 * `rgba32float`, the default for a `Float32Array`, needs an optional feature for linear filtering that PixiJS
 * doesn't request on WebGPU. Use `scaleMode: 'nearest'` with it, or pick `rgba8unorm`, `r8unorm` or
 * `rgba16float` for smooth sampling.
 * @example
 * ```ts
 * const ids = new BufferImageSource({
 *     resource: new Uint32Array([1, 2, 3, 4]),
 *     width: 1,
 *     height: 1,
 *     scaleMode: 'nearest',
 * });
 * ```
 * @example
 * A 3D noise texture for volumetric effects, sampled with `sampler3D` (GLSL) or `texture_3d<f32>` (WGSL):
 *
 * ```ts
 * const size = 64;
 * const data = new Uint8Array(size * size * size * 4);
 *
 * for (let z = 0; z < size; z++)
 * {
 *     for (let y = 0; y < size; y++)
 *     {
 *         for (let x = 0; x < size; x++)
 *         {
 *             const i = (x + (y * size) + (z * size * size)) * 4;
 *
 *             data[i] = data[i + 1] = data[i + 2] = Math.random() * 255;
 *             data[i + 3] = 255;
 *         }
 *     }
 * }
 *
 * const noise = new BufferImageSource({
 *     resource: data,
 *     width: size,
 *     height: size,
 *     depth: size,
 *     format: 'rgba8unorm',
 *     addressMode: 'repeat',
 * });
 *
 * // a fullscreen quad that shows the middle slice
 * const quad = new Geometry({
 *     attributes: {
 *         aPosition: [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1],
 *         aUV: [0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0],
 *     },
 * });
 *
 * const wgsl = `
 *     @group(0) @binding(0) var uNoise: texture_3d<f32>;
 *     @group(0) @binding(1) var uNoiseSampler: sampler;
 *
 *     struct VSOutput { @builtin(position) position: vec4f, @location(0) uv: vec2f };
 *
 *     @vertex fn mainVert(@location(0) aPosition: vec2f, @location(1) aUV: vec2f) -> VSOutput {
 *         return VSOutput(vec4f(aPosition, 0.0, 1.0), aUV);
 *     }
 *
 *     @fragment fn mainFrag(@location(0) uv: vec2f) -> @location(0) vec4f {
 *         return textureSample(uNoise, uNoiseSampler, vec3f(uv, 0.5));
 *     }
 * `;
 *
 * const mesh = new Mesh({
 *     geometry: quad,
 *     shader: Shader.from({
 *         gl: {
 *             vertex: `#version 300 es
 *                 in vec2 aPosition;
 *                 in vec2 aUV;
 *                 out vec2 vUV;
 *                 void main() { vUV = aUV; gl_Position = vec4(aPosition, 0.0, 1.0); }
 *             `,
 *             // no `precision ... sampler3D;` line needed: pixi adds it
 *             fragment: `#version 300 es
 *                 in vec2 vUV;
 *                 uniform sampler3D uNoise;
 *                 out vec4 fragColor;
 *                 void main() { fragColor = texture(uNoise, vec3(vUV, 0.5)); }
 *             `,
 *         },
 *         gpu: {
 *             vertex: { source: wgsl, entryPoint: 'mainVert' },
 *             fragment: { source: wgsl, entryPoint: 'mainFrag' },
 *         },
 *         resources: {
 *             uNoise: noise,
 *             uNoiseSampler: noise.style,
 *         },
 *     }),
 * });
 * ```
 * @category rendering
 * @advanced
 */
export class BufferImageSource extends TextureSource<TypedArray | ArrayBuffer>
{
    public static extension: ExtensionMetadata = ExtensionType.TextureSource;

    public uploadMethodId = 'buffer';

    /**
     * First texel of the range being uploaded by the current {@link BufferImageSource#update} call.
     * @internal
     */
    public _updateStart = 0;

    /**
     * One past the last texel of the range being uploaded by the current
     * {@link BufferImageSource#update} call. `Infinity` means the whole texture.
     * @internal
     */
    public _updateEnd = Infinity;

    constructor(options: BufferSourceOptions & TextureShapeOptions)
    {
        const depthOrArrayLayers = options.depth ?? options.arrayLayerCount ?? 1;
        const buffer = options.resource || new Float32Array(options.width * options.height * depthOrArrayLayers * 4);
        let format = options.format;

        if (!format)
        {
            if (buffer instanceof Float32Array)
            {
                format = 'rgba32float';
            }
            else if (buffer instanceof Int32Array)
            {
                format = 'rgba32uint';
            }
            else if (buffer instanceof Uint32Array)
            {
                format = 'rgba32uint';
            }
            else if (buffer instanceof Int16Array)
            {
                format = 'rgba16uint';
            }
            else if (buffer instanceof Uint16Array)
            {
                format = 'rgba16uint';
            }
            else if (buffer instanceof Int8Array)
            {
                format = 'bgra8unorm';
            }
            else
            {
                format = 'bgra8unorm';
            }
        }

        // uploads never premultiply integer data, and WebGL can't premultiply a 3D or array upload from a
        // buffer, so the default alphaMode must not say they did
        const noPremultiply = isIntegerFormat(format) || depthOrArrayLayers > 1;

        super({
            ...(noPremultiply && { alphaMode: 'no-premultiply-alpha' }),
            ...options,
            resource: buffer,
            format,
        });
    }

    /**
     * Uploads the buffer to the GPU. Call this after changing the data in {@link TextureSource#resource}.
     *
     * The buffer is a flat list of texels in row-major order, so texel `i` sits at
     * `x = i % width`, `y = floor(i / width) % height` and, for a 3D texture or 2D array,
     * `z = floor(i / (width * height))`. Pass a texel range to upload only that part of the
     * texture; leave it out to upload everything. For a rectangle of an image or a layer, use
     * {@link BufferImageSource#updateFrame}, which doesn't send the rest of each row.
     *
     * The upload happens immediately for every renderer that already holds the texture, and the
     * range applies to this call only. If you change several parts of the buffer, track the dirty
     * span yourself and call `update` once with the combined range. Each call has a fixed cost on
     * top of the bytes it moves, which reaches tens of microseconds on some mobile GPUs. One span
     * usually beats many small calls. When the changed layers of a 2D array aren't adjacent, call
     * `update` once for each, because one span also uploads every layer between them. With
     * `autoGenerateMipmaps`, each call rebuilds the mipmaps of every layer, so keep to one span.
     *
     * Partial uploads assume the buffer holds exactly `pixelWidth * pixelHeight * depthOrArrayLayers` texels.
     * @example
     * ```ts
     * const data = new Float32Array(4096 * 64 * 4);
     * const source = new BufferImageSource({ resource: data, width: 4096, height: 64 });
     *
     * // change texels 100 to 115 (4 floats per rgba32float texel)
     * data.fill(1, 100 * 4, 116 * 4);
     *
     * // upload only those 16 texels
     * source.update(100, 116);
     * ```
     * @example
     * ```ts
     * const layerSize = 256 * 256;
     * const data = new Uint8Array(layerSize * 8 * 4);
     * const layers = new BufferImageSource({
     *     resource: data,
     *     width: 256,
     *     height: 256,
     *     arrayLayerCount: 8,
     *     format: 'rgba8unorm',
     * });
     *
     * // rewrite layer 3, then upload only that layer
     * data.fill(255, layerSize * 3 * 4, layerSize * 4 * 4);
     * layers.update(layerSize * 3, layerSize * 4);
     * ```
     * @param start - index of the first texel to upload
     * @param end - index one past the last texel to upload (exclusive, like `TypedArray.subarray`)
     */
    public override update(start = 0, end = Infinity): void
    {
        this._updateStart = start;
        this._updateEnd = end;

        super.update();

        this._updateStart = 0;
        this._updateEnd = Infinity;
    }

    /**
     * Uploads a rectangle of the buffer to the GPU. Call this after changing part of an image. The buffer always
     * holds the whole texture, and PixiJS reads the rectangle's rows out of it. For data that isn't laid out as an
     * image, such as a run of values, use {@link BufferImageSource#update} with a texel range.
     *
     * The frame is in real pixels, the texels of the buffer, unlike {@link Texture#frame}, which is divided by the
     * source's `resolution`. In a 3D texture or 2D array, `layer` is the first slice or layer to upload and `depth`
     * how many. WebGL1 can't skip part of a row, so there it uploads the rectangle's whole rows.
     *
     * Like `update`, it uploads during the call, and each call has a fixed cost, so one frame around several small
     * changes usually beats many calls.
     * @example
     * ```ts
     * const data = new Uint8Array(1024 * 1024 * 4);
     * const source = new BufferImageSource({ resource: data, width: 1024, height: 1024, format: 'rgba8unorm' });
     *
     * // change texels in data, then upload the 64x32 rectangle that holds them
     * source.updateFrame({ x: 128, y: 256, width: 64, height: 32 });
     * ```
     * @param frame - the part to upload
     */
    public updateFrame(frame: TextureUpdateOptions): void
    {
        this._updatePart(frame);
    }

    public static test(resource: any): resource is TypedArray | ArrayBuffer
    {
        return resource instanceof Int8Array
        || resource instanceof Uint8Array
        || resource instanceof Uint8ClampedArray
        || resource instanceof Int16Array
        || resource instanceof Uint16Array
        || resource instanceof Int32Array
        || resource instanceof Uint32Array
        || resource instanceof Float32Array;
    }
}
