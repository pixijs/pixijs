import { DOMAdapter } from '../../../../environment/adapter';
import { type ImageLike } from '../../../../environment/ImageLike';
import { ExtensionType } from '../../../../extensions/Extensions';
import { ImageSource } from '../../../../rendering/renderers/shared/texture/sources/ImageSource';
import { getResolutionOfUrl } from '../../../../utils/network/getResolutionOfUrl';
import { checkDataUrl } from '../../../utils/checkDataUrl';
import { checkExtension } from '../../../utils/checkExtension';
import { WorkerManager } from '../../workers/WorkerManager';
import { LoaderParserPriority } from '../LoaderParser';
import { createTexture } from './utils/createTexture';

import type { TextureSourceOptions } from '../../../../rendering/renderers/shared/texture/sources/TextureSource';
import type { Texture } from '../../../../rendering/renderers/shared/texture/Texture';
import type { ResolvedAsset } from '../../../types';
import type { Loader } from '../../Loader';
import type { LoaderParser } from '../LoaderParser';

const validImageExtensions = ['.jpeg', '.jpg', '.png', '.webp', '.avif'];
const validImageMIMEs = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/avif',
];

/**
 * Configuration for the [loadTextures]{@link loadTextures} plugin.
 * @see loadTextures
 * @category assets
 * @advanced
 */
export interface LoadTextureConfig
{
    /**
     * When set to `true`, loading and decoding images will happen with Worker thread,
     * if available on the browser. This is much more performant as network requests
     * and decoding can be expensive on the CPU. However, not all environments support
     * Workers, in some cases it can be helpful to disable by setting to `false`.
     * @default true
     */
    preferWorkers: boolean;
    /**
     * When set to `true`, loading and decoding images will happen with `createImageBitmap`,
     * otherwise it will use `new Image()`.
     * @default true
     */
    preferCreateImageBitmap: boolean;
    /**
     * The crossOrigin value to use for images when `preferCreateImageBitmap` is `false`.
     * @default 'anonymous'
     */
    crossOrigin: ImageLike['crossOrigin'];
    /**
     * Maximum time in milliseconds to wait for a texture to load before giving up.
     * A stalled fetch (for example a half-open connection after a brief network drop)
     * never settles on its own, so without a timeout the load hangs forever and, when
     * workers are used, every worker ends up stuck and no further texture can load.
     * When the timeout fires the load rejects, the stuck worker is terminated and
     * replaced, and queued loads can proceed. Set to `0` to wait indefinitely.
     * Can be overridden per asset with `data.loadTimeout`.
     * @default 30000
     */
    loadTimeout: number;
}

/**
 * Returns a promise that resolves an ImageBitmaps.
 * This function is designed to be used by a worker.
 * Part of WorkerManager!
 * @param url - The image to load an image bitmap for
 * @param asset - Optional resolved asset containing additional texture source options
 * @param timeout - Optional time in milliseconds after which a stalled fetch is aborted.
 * 0 means no timeout.
 * @ignore
 */
export async function loadImageBitmap(
    url: string,
    asset?: ResolvedAsset<TextureSourceOptions<any>>,
    timeout = 0,
): Promise<ImageBitmap>
{
    const controller = timeout > 0 ? new AbortController() : undefined;
    const timer = controller ? setTimeout(() => controller.abort(), timeout) : undefined;

    try
    {
        const response = await DOMAdapter.get().fetch(url, controller ? { signal: controller.signal } : undefined);

        if (!response.ok)
        {
            throw new Error(`[loadImageBitmap] Failed to fetch ${url}: `
                + `${response.status} ${response.statusText}`);
        }

        const imageBlob = await response.blob();

        return asset?.data?.alphaMode === 'premultiplied-alpha'
            ? createImageBitmap(imageBlob, { premultiplyAlpha: 'none' })
            : createImageBitmap(imageBlob);
    }
    catch (e)
    {
        if (controller?.signal.aborted)
        {
            throw new Error(`[loadImageBitmap] Timed out loading ${url}`);
        }

        throw e;
    }
    finally
    {
        clearTimeout(timer);
    }
}

/**
 * A simple plugin to load our textures!
 * This makes use of imageBitmaps where available.
 * We load the `ImageBitmap` on a different thread using workers if possible.
 * We can then use the `ImageBitmap` as a source for a Pixi texture
 *
 * You can customize the behavior of this loader by setting the `config` property.
 * Which can be found [here]{@link LoadTextureConfig}
 * ```js
 * // Set the config
 * import { loadTextures } from 'pixi.js';
 *
 * loadTextures.config = {
 *    // If true we will use a worker to load the ImageBitmap
 *    preferWorkers: true,
 *    // If false we will use new Image() instead of createImageBitmap,
 *    // we'll also disable the use of workers as it requires createImageBitmap
 *    preferCreateImageBitmap: true,
 *    crossOrigin: 'anonymous',
 *    // Give up on a stalled load after 30s, so a dead connection cannot
 *    // hang the worker pool forever. 0 waits indefinitely.
 *    loadTimeout: 30000,
 * };
 * ```
 * @category assets
 * @advanced
 */
export const loadTextures: LoaderParser<Texture, TextureSourceOptions & LoadTextureConfig, LoadTextureConfig> = {

    /** used for deprecation purposes */
    name: 'loadTextures',
    id: 'texture',

    extension: {
        type: ExtensionType.LoadParser,
        priority: LoaderParserPriority.High,
        name: 'loadTextures',
    },

    config: {
        preferWorkers: true,
        preferCreateImageBitmap: true,
        crossOrigin: 'anonymous',
        loadTimeout: 30000,
    },

    test(url: string): boolean
    {
        return checkDataUrl(url, validImageMIMEs) || checkExtension(url, validImageExtensions);
    },

    async load(url: string, asset: ResolvedAsset<TextureSourceOptions & LoadTextureConfig>, loader: Loader): Promise<Texture>
    {
        let src: any = null;

        // Per-asset overrides win over the parser config, so a single retry
        // can opt out of workers (or raise the timeout) without changing
        // the global settings.
        const preferWorkers = asset.data?.preferWorkers ?? this.config.preferWorkers;
        const preferCreateImageBitmap = asset.data?.preferCreateImageBitmap ?? this.config.preferCreateImageBitmap;
        const loadTimeout = asset.data?.loadTimeout ?? this.config.loadTimeout;

        if (globalThis.createImageBitmap && preferCreateImageBitmap)
        {
            if (preferWorkers && await WorkerManager.isImageBitmapSupported())
            {
                src = await WorkerManager.loadImageBitmap(url, asset, loadTimeout);
            }
            else
            {
                src = await loadImageBitmap(url, asset, loadTimeout);
            }
        }
        else
        {
            src = await new Promise((resolve, reject) =>
            {
                src = DOMAdapter.get().createImage();
                src.crossOrigin = this.config.crossOrigin;

                src.src = url;
                if (src.complete)
                {
                    resolve(src);
                }
                else
                {
                    src.onload = (): void =>
                    {
                        resolve(src);
                    };
                    src.onerror = reject;
                }
            });
        }

        const {
            preferWorkers: _preferWorkers,
            preferCreateImageBitmap: _preferCreateImageBitmap,
            loadTimeout: _loadTimeout,
            ...rest
        } = asset.data ?? {};

        const base = new ImageSource({
            resource: src,
            alphaMode: 'premultiply-alpha-on-upload',
            resolution: asset.data?.resolution || getResolutionOfUrl(url),
            ...rest,
        });

        return createTexture(base, loader, url);
    },

    unload(texture: Texture): void
    {
        texture.destroy(true);
    }
};
