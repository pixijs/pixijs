import { GraphicsPath } from '../../path/GraphicsPath';

/**
 * Split an SVG path into one path per subpath, based on Move commands.
 * The whole path is parsed before it is split, as a relative move starts from the point where the
 * previous subpath ended.
 * @param pathData - The SVG path data string
 * @returns Array of paths, one for each subpath
 * @internal
 */
export function extractSubpaths(pathData: string): GraphicsPath[]
{
    const subpaths: GraphicsPath[] = [];

    for (const instruction of new GraphicsPath(pathData).instructions)
    {
        if (instruction.action === 'moveTo' || subpaths.length === 0)
        {
            subpaths.push(new GraphicsPath(undefined, true)); // Always use evenodd for hole processing
        }

        subpaths[subpaths.length - 1].instructions.push(instruction);
    }

    return subpaths;
}

/**
 * Calculate the area of a path, as the area of its bounding box
 * @param path - The path to measure
 * @returns The estimated area of the path
 * @internal
 */
export function calculatePathArea(path: GraphicsPath): number
{
    const bounds = path.bounds;

    return bounds.isValid ? bounds.width * bounds.height : 0;
}
