import { ExtensionType } from '../../../extensions/Extensions';
import { warn } from '../../../utils/logging/warn';
import { Geometry } from '../shared/geometry/Geometry';
import { Shader } from '../shared/shader/Shader';
import { State } from '../shared/state/State';
import { CanvasSource } from '../shared/texture/sources/CanvasSource';
import { TextureSource } from '../shared/texture/sources/TextureSource';
import { Texture } from '../shared/texture/Texture';
import { GlProgram } from './shader/GlProgram';

import type { RenderOptions } from '../shared/system/AbstractRenderer';
import type { System } from '../shared/system/System';
import type { WebGLRenderer } from './WebGLRenderer';

const bigTriangleGeometry = new Geometry({
    attributes: {
        aPosition: [
            -1.0, -1.0, // Bottom left corner
            3.0, -1.0, // Bottom right corner, extending beyond right edge
            -1.0, 3.0 // Top left corner, extending beyond top edge
        ],
    },
});

/**
 * The options for the back buffer system.
 * @category rendering
 * @property {boolean} [useBackBuffer=false] - if true will use the back buffer where required
 * @property {boolean} [antialias=false] - if true will ensure the texture is antialiased
 * @advanced
 */
export interface GlBackBufferOptions
{
    /**
     * if true will use the back buffer where required
     * @default false
     */
    useBackBuffer?: boolean;
    /** if true will ensure the texture is antialiased */
    antialias?: boolean;
}

/**
 * For blend modes you need to know what pixels you are actually drawing to. For this to be possible in WebGL
 * we need to render to a texture and then present that texture to the screen. This system manages that process.
 *
 * As the main scene is rendered to a texture, it means we can sample it and copy its pixels,
 * something not possible on the main canvas.
 *
 * If antialiasing is set to to true and useBackBuffer is set to true, then the back buffer will be antialiased.
 * and the main gl context will not.
 *
 * You only need to activate this back buffer if you are using a blend mode that requires it.
 *
 * to activate is simple, you pass `useBackBuffer:true` to your render options
 * @category rendering
 * @advanced
 */
export class GlBackBufferSystem implements System<GlBackBufferOptions>
{
    /** @ignore */
    public static extension = {
        type: [
            ExtensionType.WebGLSystem,
        ],
        name: 'backBuffer',
        priority: 1
    } as const;

    /** default options for the back buffer system */
    public static defaultOptions: GlBackBufferOptions = {
        /** if true will use the back buffer where required */
        useBackBuffer: false,
    };

    /** if true, the back buffer is used */
    public useBackBuffer = false;

    /**
     * One back-buffer texture per target color source. With multiView the renderer alternates between
     * canvases of different sizes, and a single shared texture would reallocate its GL texture and MSAA
     * renderbuffers on every switch.
     */
    private readonly _backBufferTextures: Map<TextureSource, Texture> = new Map();
    /** Per-source 'destroy' handlers, kept so the map entry can be evicted and the listener detached. */
    private readonly _sourceDestroyHandlers: Map<TextureSource, () => void> = new Map();
    /** The back-buffer texture for the current render, drawn to the real target in renderEnd */
    private _backBufferTexture: Texture;
    private readonly _renderer: WebGLRenderer;
    private _targetTexture: TextureSource;
    private _useBackBufferThisRender = false;
    private _antialias: boolean;
    private _state: State;
    private _bigTriangleShader: Shader;

    constructor(renderer: WebGLRenderer)
    {
        this._renderer = renderer;
    }

    public init(options: GlBackBufferOptions = {})
    {
        const { useBackBuffer, antialias } = { ...GlBackBufferSystem.defaultOptions, ...options };

        this.useBackBuffer = useBackBuffer;

        this._antialias = antialias;

        if (!this._renderer.context.supports.msaa)
        {
            warn('antialiasing, is not supported on when using the back buffer');

            this._antialias = false;
        }

        this._state = State.for2d();

        const bigTriangleProgram = new GlProgram({
            vertex: `
                attribute vec2 aPosition;
                out vec2 vUv;

                void main() {
                    gl_Position = vec4(aPosition, 0.0, 1.0);

                    vUv = (aPosition + 1.0) / 2.0;

                    // flip dem UVs
                    vUv.y = 1.0 - vUv.y;
                }`,
            fragment: `
                in vec2 vUv;
                out vec4 finalColor;

                uniform sampler2D uTexture;

                void main() {
                    finalColor = texture(uTexture, vUv);
                }`,
            name: 'big-triangle',
        });

        this._bigTriangleShader = new Shader({
            glProgram: bigTriangleProgram,
            resources: {
                uTexture: Texture.WHITE.source,
            },
        });
    }

    /**
     * This is called before the RenderTargetSystem is started. This is where
     * we replace the target with the back buffer if required.
     * @param options - The options for this render.
     */
    protected renderStart(options: RenderOptions)
    {
        const renderTarget = this._renderer.renderTarget.getRenderTarget(options.target);

        this._useBackBufferThisRender = this.useBackBuffer && !!renderTarget.isRoot;

        if (this._useBackBufferThisRender)
        {
            const renderTarget = this._renderer.renderTarget.getRenderTarget(options.target);
            const resource = renderTarget.colorTexture.resource;

            // swapping in the back buffer hides the real canvas from the GL adaptor's prerender, which
            // grows the shared multiView canvas, so grow it here or a resized canvas gets clipped
            if (this._renderer.context.multiView && CanvasSource.test(resource))
            {
                this._renderer.context.ensureCanvasSize(resource);
            }

            this._targetTexture = renderTarget.colorTexture;
            this._backBufferTexture = this._getBackBufferTexture(renderTarget.colorTexture);

            options.target = this._backBufferTexture;
        }
    }

    protected renderEnd()
    {
        this._presentBackBuffer();
    }

    private _presentBackBuffer()
    {
        const renderer = this._renderer;

        renderer.renderTarget.finishRenderPass();

        if (!this._useBackBufferThisRender) return;

        renderer.renderTarget.bind({ target: this._targetTexture, clear: false });

        this._bigTriangleShader.resources.uTexture = this._backBufferTexture.source;

        renderer.encoder.draw({
            geometry: bigTriangleGeometry,
            shader: this._bigTriangleShader,
            state: this._state,
        });

        // RenderTargetSystem.postrender only sees the back-buffer texture, so present the real target here
        renderer.renderTarget.presentRenderSurface(this._targetTexture);
    }

    private _getBackBufferTexture(targetSourceTexture: TextureSource)
    {
        let backBufferTexture = this._backBufferTextures.get(targetSourceTexture);

        if (!backBufferTexture)
        {
            backBufferTexture = new Texture({
                source: new TextureSource({
                    width: targetSourceTexture.width,
                    height: targetSourceTexture.height,
                    resolution: targetSourceTexture._resolution,
                    antialias: this._antialias,
                }),
            });

            this._backBufferTextures.set(targetSourceTexture, backBufferTexture);

            // drop the back buffer when its target source is destroyed
            const onSourceDestroy = (): void => this._releaseBackBufferTexture(targetSourceTexture);

            targetSourceTexture.once('destroy', onSourceDestroy);
            this._sourceDestroyHandlers.set(targetSourceTexture, onSourceDestroy);
        }

        // this will not resize if its the same size already! No extra check required
        backBufferTexture.source.resize(
            targetSourceTexture.width,
            targetSourceTexture.height,
            targetSourceTexture._resolution,
        );

        return backBufferTexture;
    }

    private _releaseBackBufferTexture(source: TextureSource): void
    {
        const backBufferTexture = this._backBufferTextures.get(source);

        if (!backBufferTexture) return;

        const onSourceDestroy = this._sourceDestroyHandlers.get(source);

        if (onSourceDestroy)
        {
            source.off('destroy', onSourceDestroy);
            this._sourceDestroyHandlers.delete(source);
        }

        // the present shader can still hold this source, and destroying a bound source warns
        this._bigTriangleShader.resources.uTexture = Texture.WHITE.source;
        // the source is this system's own, and keeps its GL texture and framebuffer until destroyed
        backBufferTexture.destroy(true);
        this._backBufferTextures.delete(source);

        if (this._backBufferTexture === backBufferTexture)
        {
            this._backBufferTexture = null;
        }
    }

    /** destroys the back buffer */
    public destroy()
    {
        this._backBufferTextures.forEach((_, source) => this._releaseBackBufferTexture(source));
    }
}
