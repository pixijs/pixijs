/**
 * Parses a float value from an SVG element's attribute.
 * This is commonly used for parsing numeric attributes like coordinates, dimensions,
 * and other measurements from SVG elements.
 * @param svg - The SVG element to get the attribute from
 * @param id - The name of the attribute to parse (e.g. 'x', 'y', 'width', etc)
 * @param defaultValue - The value to return if the attribute doesn't exist or can't be parsed
 * @returns The parsed float value, or the default value if parsing fails
 * @example
 * // For SVG: <rect x="10.5" width="20"/>
 * parseSVGFloatAttribute(rectElement, 'x', 0) // Returns 10.5
 * parseSVGFloatAttribute(rectElement, 'y', 0) // Returns 0 since y is not specified
 *
 * // A length in px is the same as a plain number: <rect width="20px"/>
 * parseSVGFloatAttribute(rectElement, 'width', 0) // Returns 20
 * @internal
 */
export function parseSVGFloatAttribute(svg: SVGElement, id: string, defaultValue: number): number
{
    const value = svg.getAttribute(id);

    if (!value) return defaultValue;

    // px is the user unit, so "20px" is the same length as "20"
    const parsed = Number(value.trim().replace(/px$/i, ''));

    return Number.isNaN(parsed) ? defaultValue : parsed;
}
