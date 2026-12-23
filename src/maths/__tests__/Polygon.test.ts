import { Point } from '../point/Point';
import { Polygon } from '../shapes/Polygon';
import { Rectangle } from '../shapes/Rectangle';

describe('Polygon', () =>
{
    describe('getBounds', () =>
    {
        it('should return an empty finite rectangle for an empty polygon', () =>
        {
            const bounds = new Polygon([]).getBounds();

            expect(bounds).toEqual(new Rectangle(0, 0, 0, 0));
        });

        it('should reset a reused output rectangle after the polygon is cleared', () =>
        {
            const polygon = new Polygon([10, 20, 30, 20, 30, 40]);
            const bounds = new Rectangle();

            expect(polygon.getBounds(bounds)).toBe(bounds);
            expect(bounds).toEqual(new Rectangle(10, 20, 20, 20));

            polygon.points.length = 0;

            expect(polygon.getBounds(bounds)).toBe(bounds);
            expect(bounds).toEqual(new Rectangle(0, 0, 0, 0));
        });

        it('should preserve the bounds of a single point', () =>
        {
            expect(new Polygon([10, 20]).getBounds()).toEqual(new Rectangle(10, 20, 0, 0));
        });
    });

    describe('constructor', () =>
    {
        it('should accept a spread of values', () =>
        {
            const polygon = new Polygon(0, 0, 10, 0, 0, 10);

            expect(polygon.points).toHaveLength(6);
        });

        it('should accept a spread of points', () =>
        {
            const polygon = new Polygon(
                new Point(0, 0),
                new Point(10, 0),
                new Point(0, 10)
            );

            expect(polygon.points).toHaveLength(6);
        });

        it('should accept an array of values', () =>
        {
            const polygon = new Polygon([0, 0, 10, 0, 0, 10]);

            expect(polygon.points).toHaveLength(6);
        });

        it('should accept an array of points', () =>
        {
            const polygon = new Polygon([
                new Point(0, 0),
                new Point(10, 0),
                new Point(0, 10),
            ]);

            expect(polygon.points).toHaveLength(6);
        });
    });

    describe('clone', () =>
    {
        it('should create a copy', () =>
        {
            const polygon1 = new Polygon(0, 0, 10, 0, 0, 10);

            polygon1.closePath = !polygon1.closePath;

            const polygon2 = polygon1.clone();

            expect(polygon1.points).toHaveLength(6);
            expect(polygon1.points).toHaveLength(6);

            for (let i = 0; i < 6; i++)
            {
                expect(polygon1.points[i]).toEqual(polygon2.points[i]);
            }

            expect(polygon1.closePath).toEqual(polygon2.closePath);
            polygon2.points.push(0, 0);

            expect(polygon1.points).toHaveLength(6);
            expect(polygon2.points).toHaveLength(8);
        });
    });

    describe('contains', () =>
    {
        it('should include points inside', () =>
        {
            const polygon = new Polygon(0, 0, 10, 0, 10, 10, 0, 10, 0, 0);

            expect(polygon.contains(1, 1)).toBe(true);
            expect(polygon.contains(1, 9)).toBe(true);
            expect(polygon.contains(9, 1)).toBe(true);
            expect(polygon.contains(9, 9)).toBe(true);
        });

        it('should exclude bounds', () =>
        {
            const polygon = new Polygon(0, 0, 10, 0, 10, 10, 0, 10, 0, 0);

            expect(polygon.contains(0, 10)).toBe(false);
            expect(polygon.contains(10, 0)).toBe(false);
            expect(polygon.contains(10, 10)).toBe(false);
        });

        it('should exclude points outside', () =>
        {
            const polygon = new Polygon(0, 0, 10, 0, 10, 10, 0, 10, 0, 0);

            expect(polygon.contains(-1, -1)).toBe(false);
            expect(polygon.contains(-1, 11)).toBe(false);
            expect(polygon.contains(11, -1)).toBe(false);
            expect(polygon.contains(11, 11)).toBe(false);
        });
    });

    describe('strokeContains', () =>
    {
        const polygon: Polygon = new Polygon([0, 0, 10, 0, 10, 10, 0, 10, 0, 0]);

        test('returns false for a point inside the polygon with larger stroke width', () =>
        {
            expect(polygon.strokeContains(5, 5, 3)).toBe(false);
        });

        test('returns true for a point on the polygon edge with larger stroke width', () =>
        {
            expect(polygon.strokeContains(0, 0, 2)).toBe(true);
            expect(polygon.strokeContains(5, 0, 4)).toBe(true);
            expect(polygon.strokeContains(10, 5, 2)).toBe(true);
        });

        test('returns true for a point near the polygon edge within larger stroke width', () =>
        {
            expect(polygon.strokeContains(0, 1.5, 2)).toBe(true);
            expect(polygon.strokeContains(5, -2, 4)).toBe(true);
            expect(polygon.strokeContains(11, 5, 3)).toBe(true);
        });

        test('returns false for a point outside the polygon and beyond the larger stroke width', () =>
        {
            expect(polygon.strokeContains(-3, -3, 2)).toBe(false);
            expect(polygon.strokeContains(15, 0, 4)).toBe(false);
            expect(polygon.strokeContains(0, 12, 3)).toBe(false);
            expect(polygon.strokeContains(0, 13, 3)).toBe(false);
        });

        const polygonClosePathTrue: Polygon = new Polygon([0, 0, 10, 0, 10, 10, 0, 10]);

        test('returns true for a point on the polygon closePath edge', () =>
        {
            expect(polygonClosePathTrue.strokeContains(0, 3, 1)).toBe(true);
            expect(polygonClosePathTrue.strokeContains(0, 5, 1)).toBe(true);
            expect(polygonClosePathTrue.strokeContains(0, 7, 1)).toBe(true);
        });

        const polygonClosePathFalse: Polygon = new Polygon([0, 0, 10, 0, 10, 10, 0, 10]);

        polygonClosePathFalse.closePath = false;

        test('returns false for a point on the polygon closePath edge', () =>
        {
            expect(polygonClosePathFalse.strokeContains(0, 3, 1)).toBe(false);
            expect(polygonClosePathFalse.strokeContains(0, 5, 1)).toBe(false);
            expect(polygonClosePathFalse.strokeContains(0, 7, 1)).toBe(false);
        });

        describe('alignment', () =>
        {
            // the same square wound both ways, so the stroke has to land on the same side of
            // the left edge (x = 0) in both cases
            const clockwise: Polygon = new Polygon([0, 0, 100, 0, 100, 100, 0, 100]);
            const counterClockwise: Polygon = new Polygon([0, 0, 0, 100, 100, 100, 100, 0]);
            const polygons = [clockwise, counterClockwise];

            test('centers the stroke on the edge by default', () =>
            {
                for (const polygon of polygons)
                {
                    expect(polygon.strokeContains(-10, 50, 20)).toBe(true);
                    expect(polygon.strokeContains(10, 50, 20)).toBe(true);
                    expect(polygon.strokeContains(-11, 50, 20)).toBe(false);
                    expect(polygon.strokeContains(11, 50, 20)).toBe(false);
                }
            });

            test('puts the stroke outside the polygon with alignment 0', () =>
            {
                for (const polygon of polygons)
                {
                    expect(polygon.strokeContains(-20, 50, 20, 0)).toBe(true);
                    expect(polygon.strokeContains(-1, 50, 20, 0)).toBe(true);
                    expect(polygon.strokeContains(-21, 50, 20, 0)).toBe(false);
                    expect(polygon.strokeContains(1, 50, 20, 0)).toBe(false);
                }
            });

            test('puts the stroke inside the polygon with alignment 1', () =>
            {
                for (const polygon of polygons)
                {
                    expect(polygon.strokeContains(20, 50, 20, 1)).toBe(true);
                    expect(polygon.strokeContains(1, 50, 20, 1)).toBe(true);
                    expect(polygon.strokeContains(21, 50, 20, 1)).toBe(false);
                    expect(polygon.strokeContains(-1, 50, 20, 1)).toBe(false);
                }
            });

            test('keeps the stroke on its side of the edges at the corners', () =>
            {
                const repeatedPoint = new Polygon([0, 0, 100, 0, 100, 100, 0, 100, 0, 0]);

                for (const polygon of [...polygons, repeatedPoint])
                {
                    // outside the square, next to the corners
                    for (const [x, y] of [[-10, 10], [10, -10], [110, 90], [90, 110], [-5, -5], [105, 105]])
                    {
                        expect(polygon.strokeContains(x, y, 20, 0)).toBe(true);
                        expect(polygon.strokeContains(x, y, 20, 1)).toBe(false);
                    }

                    // inside the square, next to the corners
                    for (const [x, y] of [[5, 5], [95, 5], [95, 95], [5, 95]])
                    {
                        expect(polygon.strokeContains(x, y, 20, 0)).toBe(false);
                        expect(polygon.strokeContains(x, y, 20, 1)).toBe(true);
                    }
                }
            });

            test('covers the outside of a sharp corner', () =>
            {
                const spike = new Polygon([0, 0, 100, 10, 0, 20]);

                expect(spike.strokeContains(110, 12, 20, 0)).toBe(true);
                expect(spike.strokeContains(110, 8, 20, 0)).toBe(true);
                expect(spike.strokeContains(110, 12, 20, 1)).toBe(false);
                expect(spike.strokeContains(110, 8, 20, 1)).toBe(false);
            });

            test('keeps the stroke on its side at the corner of an open path', () =>
            {
                const path = new Polygon([0, 0, 100, 0, 100, 100]);

                path.closePath = false;

                expect(path.strokeContains(110, 10, 20, 0)).toBe(true);
                expect(path.strokeContains(90, -10, 20, 0)).toBe(true);
                expect(path.strokeContains(110, 10, 20, 1)).toBe(false);
                expect(path.strokeContains(90, -10, 20, 1)).toBe(false);
            });
        });

        // Add additional tests as necessary
    });

    describe('containsPolygon', () =>
    {
        // Layer 1: Bounds check
        it('should early-out true when bounds are fully contained', () =>
        {
            const outer = new Polygon([
                0, 0,
                100, 0,
                100, 100,
                0, 100,
            ]);

            const inner = new Polygon([
                25, 25,
                75, 25,
                75, 75,
                25, 75,
            ]);

            // This should pass on the first bounds check
            expect(outer.containsPolygon(inner)).toBe(true);
        });

        // Layer 2: Points-in-bounds check
        it('should fail fast when points are outside bounds', () =>
        {
            const polygon1 = new Polygon([
                50, 50,
                100, 50,
                100, 100,
                50, 100,
            ]);

            const polygon2 = new Polygon([
                25, 75, // This point is outside polygon1's bounds
                75, 75,
                75, 125,
                25, 125,
            ]);

            // This should fail at the points-in-bounds check
            expect(polygon1.containsPolygon(polygon2)).toBe(false);
        });

        // Test all three layers with a failing case
        it('should handle complex non-containment case', () =>
        {
            const polygon1 = new Polygon([
                0, 0,
                100, 0,
                100, 100,
                50, 50, // concave point
                0, 100,
            ]);

            const polygon2 = new Polygon([
                60, 60,
                90, 60,
                75, 80,
            ]);

            // Points are within bounds but not within polygon
            expect(polygon1.containsPolygon(polygon2)).toBe(false);
        });
    });
});
