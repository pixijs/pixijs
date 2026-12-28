import type { GlRenderingContext } from '../context/GlRenderingContext';

/** @private */
export class IGLUniformData
{
    public location: WebGLUniformLocation;
    public value: number | boolean | Float32Array | Int32Array | Uint32Array | boolean[];
}

/**
 * Helper class to create a WebGL Program
 * @private
 */
export class GlProgramData
{
    /** The shader program. */
    public program: WebGLProgram;

    /**
     * Holds the uniform data which contains uniform locations
     * and current uniform values used for caching and preventing unneeded GPU commands.
     */
    public uniformData: Record<string, any>;

    /**
     * UniformGroups holds the various upload functions for the shader. Each uniform group
     * and program have a unique upload function generated.
     */
    public uniformGroups: Record<string, any>;

    /** A hash for lazily-generated uniform uploading functions. */
    public uniformSync: Record<string, any>;

    /**
     * A place where dirty ticks are stored for groups
     * If a tick here does not match with the Higher level Programs tick, it means
     * we should re upload the data.
     */
    public uniformDirtyGroups: Record<string, any>;

    private readonly _gl: GlRenderingContext;

    /**
     * Makes a new Pixi program.
     * @param program - webgl program
     * @param uniformData - uniforms
     * @param gl - the context that created the program, used to delete it on destroy
     */
    constructor(program: WebGLProgram, uniformData: {[key: string]: IGLUniformData}, gl?: GlRenderingContext)
    {
        this.program = program;
        this.uniformData = uniformData;
        this.uniformGroups = {};
        this.uniformDirtyGroups = {};
        this._gl = gl;
    }

    /** Destroys this program. */
    public destroy(): void
    {
        if (this.program && this._gl)
        {
            this._gl.deleteProgram(this.program);
        }

        this.uniformData = null;
        this.uniformGroups = null;
        this.uniformDirtyGroups = null;
        this.program = null;
    }
}
