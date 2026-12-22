import { warn } from '../../../../utils/logging/warn';
import { GraphicsPath } from '../path/GraphicsPath';
import { parseSVGDefinitions } from './parseSVGDefinitions';
import { parseSVGFloatAttribute } from './parseSVGFloatAttribute';
import { parseSVGStyle } from './parseSVGStyle';
import { checkForNestedPattern } from './utils/fillOperations';
import { appendSVGPath, calculatePathArea, extractSubpaths } from './utils/pathOperations';

import type { FillGradient } from '../fill/FillGradient';
import type { FillStyle, StrokeStyle } from '../FillTypes';
import type {
    GraphicsContext,
} from '../GraphicsContext';

/** The SVG elements that are drawn, rather than only containing others. */
const shapeElements = ['path', 'circle', 'rect', 'ellipse', 'line', 'polygon', 'polyline'];

/**
 * Represents a session for SVG parsing. Contains the current state and resources needed during parsing.
 * @internal
 */
export interface Session
{
    /** The graphics context to render to */
    context: GraphicsContext;
    /** The current path being constructed */
    path: GraphicsPath;
    /** Map of definitions by id */
    defs: Record<string, FillGradient>;
}

/**
 * Parses an SVG element or string and renders it to a graphics context.
 * Handles both SVG strings and SVG DOM elements as input.
 * @param svg - The SVG content to parse, either as a string or element
 * @param graphicsContext - Optional graphics context to render to
 * @returns The graphics context with the SVG rendered into it
 * @internal
 */
export function SVGParser(
    svg: string | SVGElement | SVGSVGElement,
    graphicsContext?: GraphicsContext
): GraphicsContext
{
    // Convert string input to SVG element
    if (typeof svg === 'string')
    {
        // eslint-disable-next-line no-restricted-globals
        const div = document.createElement('div');

        div.innerHTML = svg.trim();
        svg = div.querySelector('svg') as SVGElement;
    }

    // Initialize parsing session
    const session = {
        context: graphicsContext,
        defs: {},
        path: new GraphicsPath(),
    };

    // Parse definitions (gradients, etc) first
    parseSVGDefinitions(svg, session);

    // Process all child elements except defs
    const children = svg.children;

    const { fillStyle, strokeStyle, isFillNone, isStrokeNone } = parseSVGStyle(svg, session);

    for (let i = 0; i < children.length; i++)
    {
        const child = children[i] as SVGElement;

        if (child.nodeName.toLowerCase() === 'defs') continue;
        renderChildren(child, session, fillStyle, strokeStyle, isFillNone, isStrokeNone);
    }

    return graphicsContext;
}

/**
 * Recursively renders SVG elements and their children.
 * Handles styling inheritance and different SVG shape types.
 * @param svg - The SVG element to render
 * @param session - The current parsing session
 * @param fillStyle - The inherited fill style
 * @param strokeStyle - The inherited stroke style
 * @param isFillNone - Whether the inherited fill is `none`
 * @param isStrokeNone - Whether the inherited stroke is `none`
 */
function renderChildren(
    svg: SVGElement,
    session: Session,
    fillStyle: FillStyle,
    strokeStyle: StrokeStyle,
    isFillNone: boolean,
    isStrokeNone: boolean
): void
{
    const children = svg.children;

    // Parse element's style and merge with inherited styles
    const style = parseSVGStyle(svg, session);
    const { fillStyle: f1, strokeStyle: s1 } = style;

    if (f1 && fillStyle)
    {
        fillStyle = { ...fillStyle, ...f1 };
    }
    else if (f1)
    {
        fillStyle = f1;
    }

    if (s1 && strokeStyle)
    {
        strokeStyle = { ...strokeStyle, ...s1 };
    }
    else if (s1)
    {
        strokeStyle = s1;
    }

    // An element's own paint, or `none`, replaces the inherited one
    if (style.useFill || style.isFillNone) isFillNone = style.isFillNone;
    if (style.useStroke || style.isStrokeNone) isStrokeNone = style.isStrokeNone;

    // Children inherit the merged styles, even if this element isn't painted with them
    const inheritedFillStyle = fillStyle;
    const inheritedStrokeStyle = strokeStyle;

    if (isFillNone) fillStyle = null;
    if (isStrokeNone) strokeStyle = null;

    const nodeName = svg.nodeName.toLowerCase();

    // Lines are only ever stroked
    if (isStrokeNone && (nodeName === 'line' || nodeName === 'polyline')) return;

    if (!fillStyle && !strokeStyle)
    {
        // A shape with no fill and no stroke draws nothing
        if (isFillNone && shapeElements.includes(nodeName)) return;

        // Default to black fill if no styles specified
        fillStyle = { color: 0 };
    }

    // Variables for shape attributes
    let x;
    let y;
    let x1;
    let y1;
    let x2;
    let y2;
    let cx;
    let cy;
    let r;
    let rx;
    let ry;
    let points;
    let pointsString;
    let d;
    let graphicsPath;
    let width;
    let height;

    // Handle different SVG element types
    switch (nodeName)
    {
        case 'path':
        {
            d = svg.getAttribute('d') as string;

            const fillRule = svg.getAttribute('fill-rule') as string;

            const subpaths = extractSubpaths(d);
            const hasExplicitEvenodd = fillRule === 'evenodd';
            const hasMultipleSubpaths = subpaths.length > 1;

            const shouldProcessHoles = hasExplicitEvenodd && hasMultipleSubpaths;

            if (shouldProcessHoles)
            {
                const subpathsWithArea = subpaths.map((subpath) => ({
                    path: subpath,
                    area: calculatePathArea(subpath)
                }));

                subpathsWithArea.sort((a, b) => b.area - a.area);

                // For complex cases, prefer multiple holes approach
                const useMultipleHolesApproach = subpaths.length > 3 || !checkForNestedPattern(subpathsWithArea);

                if (useMultipleHolesApproach)
                {
                    // Multiple holes approach: first (largest) is fill, rest are holes
                    for (let i = 0; i < subpathsWithArea.length; i++)
                    {
                        const subpath = subpathsWithArea[i];
                        const isMainShape = i === 0;

                        session.context.beginPath();
                        const newPath = new GraphicsPath(undefined, true); // Always use evenodd for hole processing

                        appendSVGPath(subpath.path, newPath);
                        session.context.path(newPath);

                        if (isMainShape)
                        {
                            if (fillStyle) session.context.fill(fillStyle);
                            if (strokeStyle) session.context.stroke(strokeStyle);
                        }
                        else
                        {
                            session.context.cut();
                        }
                    }
                }
                else
                {
                    // Nested holes approach: alternate between fill and cut
                    for (let i = 0; i < subpathsWithArea.length; i++)
                    {
                        const subpath = subpathsWithArea[i];
                        const isHole = i % 2 === 1; // Odd indices are holes

                        session.context.beginPath();
                        const newPath = new GraphicsPath(undefined, true); // Always use evenodd for hole processing

                        appendSVGPath(subpath.path, newPath);
                        session.context.path(newPath);

                        if (isHole)
                        {
                            session.context.cut();
                        }
                        else
                        {
                            if (fillStyle) session.context.fill(fillStyle);
                            if (strokeStyle) session.context.stroke(strokeStyle);
                        }
                    }
                }
            }
            else
            {
                const useEvenoddForGraphicsPath = fillRule ? (fillRule === 'evenodd') : true;

                graphicsPath = new GraphicsPath(d, useEvenoddForGraphicsPath);
                session.context.path(graphicsPath);
                if (fillStyle) session.context.fill(fillStyle);
                if (strokeStyle) session.context.stroke(strokeStyle);
            }
            break;
        }

        case 'circle':
            cx = parseSVGFloatAttribute(svg, 'cx', 0);
            cy = parseSVGFloatAttribute(svg, 'cy', 0);
            r = parseSVGFloatAttribute(svg, 'r', 0);
            session.context.ellipse(cx, cy, r, r);
            if (fillStyle) session.context.fill(fillStyle);
            if (strokeStyle) session.context.stroke(strokeStyle);
            break;

        case 'rect':
            x = parseSVGFloatAttribute(svg, 'x', 0);
            y = parseSVGFloatAttribute(svg, 'y', 0);
            width = parseSVGFloatAttribute(svg, 'width', 0);
            height = parseSVGFloatAttribute(svg, 'height', 0);
            rx = parseSVGFloatAttribute(svg, 'rx', 0);
            ry = parseSVGFloatAttribute(svg, 'ry', 0);

            if (rx || ry)
            {
                session.context.roundRect(x, y, width, height, rx || ry);
            }
            else
            {
                session.context.rect(x, y, width, height);
            }

            if (fillStyle) session.context.fill(fillStyle);
            if (strokeStyle) session.context.stroke(strokeStyle);
            break;

        case 'ellipse':
            cx = parseSVGFloatAttribute(svg, 'cx', 0);
            cy = parseSVGFloatAttribute(svg, 'cy', 0);
            rx = parseSVGFloatAttribute(svg, 'rx', 0);
            ry = parseSVGFloatAttribute(svg, 'ry', 0);

            session.context.beginPath();
            session.context.ellipse(cx, cy, rx, ry);

            if (fillStyle) session.context.fill(fillStyle);
            if (strokeStyle) session.context.stroke(strokeStyle);
            break;

        case 'line':
            x1 = parseSVGFloatAttribute(svg, 'x1', 0);
            y1 = parseSVGFloatAttribute(svg, 'y1', 0);
            x2 = parseSVGFloatAttribute(svg, 'x2', 0);
            y2 = parseSVGFloatAttribute(svg, 'y2', 0);

            session.context.beginPath();
            session.context.moveTo(x1, y1);
            session.context.lineTo(x2, y2);

            if (strokeStyle) session.context.stroke(strokeStyle);
            break;

        case 'polygon':
            pointsString = svg.getAttribute('points') as string;
            points = pointsString.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi).map(Number);
            session.context.poly(points, true);
            if (fillStyle) session.context.fill(fillStyle);
            if (strokeStyle) session.context.stroke(strokeStyle);
            break;

        case 'polyline':
            pointsString = svg.getAttribute('points') as string;
            points = pointsString.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi).map(Number);
            session.context.poly(points, false);
            if (strokeStyle) session.context.stroke(strokeStyle);
            break;

        // Group elements - just process children
        case 'g':
        case 'svg':
            break;

        default: {
            // Log unsupported elements
            warn(`[SVG parser] <${svg.nodeName}> elements unsupported`);
            break;
        }
    }

    // Recursively process child elements
    for (let i = 0; i < children.length; i++)
    {
        renderChildren(
            children[i] as SVGElement,
            session,
            inheritedFillStyle,
            inheritedStrokeStyle,
            isFillNone,
            isStrokeNone
        );
    }
}
