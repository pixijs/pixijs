import { getTexelRangeBoxes } from '../getTexelRangeBoxes';

import type { TexelBox } from '../getTexelRangeBoxes';

type Box = [x: number, y: number, z: number, width: number, height: number, depthOrArrayLayers: number];

function boxes(start: number, end: number, width: number, height: number, depthOrArrayLayers = 1): Box[]
{
    const out: TexelBox[] = Array.from({ length: 5 }, () => ({
        x: 0, y: 0, z: 0, width: 0, height: 0, depthOrArrayLayers: 0,
    }));
    const count = getTexelRangeBoxes(start, end, width, height, depthOrArrayLayers, out);

    return out.slice(0, count).map((b) => [b.x, b.y, b.z, b.width, b.height, b.depthOrArrayLayers]);
}

describe('getTexelRangeBoxes', () =>
{
    it('should cover the whole texture with one box', () =>
    {
        expect(boxes(0, Infinity, 8, 4)).toEqual([[0, 0, 0, 8, 4, 1]]);
        expect(boxes(0, 32, 8, 4)).toEqual([[0, 0, 0, 8, 4, 1]]);
    });

    it('should return a single texel as a 1x1 box', () =>
    {
        expect(boxes(13, 14, 8, 4)).toEqual([[5, 1, 0, 1, 1, 1]]);
    });

    it('should keep a range inside one row as one box', () =>
    {
        expect(boxes(9, 15, 8, 4)).toEqual([[1, 1, 0, 6, 1, 1]]);
    });

    it('should keep a range ending exactly at a row end as one box', () =>
    {
        expect(boxes(10, 16, 8, 4)).toEqual([[2, 1, 0, 6, 1, 1]]);
    });

    it('should merge whole rows into one box', () =>
    {
        expect(boxes(8, 24, 8, 4)).toEqual([[0, 1, 0, 8, 2, 1]]);
    });

    it('should split a range into partial first row, whole rows and partial last row', () =>
    {
        expect(boxes(5, 29, 8, 4)).toEqual([
            [5, 0, 0, 3, 1, 1],
            [0, 1, 0, 8, 2, 1],
            [0, 3, 0, 5, 1, 1],
        ]);
    });

    it('should split a range across one row boundary into two boxes', () =>
    {
        expect(boxes(6, 10, 8, 4)).toEqual([
            [6, 0, 0, 2, 1, 1],
            [0, 1, 0, 2, 1, 1],
        ]);
    });

    it('should end at a partial last row that starts on a row boundary', () =>
    {
        expect(boxes(8, 20, 8, 4)).toEqual([
            [0, 1, 0, 8, 1, 1],
            [0, 2, 0, 4, 1, 1],
        ]);
    });

    it('should start mid-row and end on a row boundary', () =>
    {
        expect(boxes(5, 24, 8, 4)).toEqual([
            [5, 0, 0, 3, 1, 1],
            [0, 1, 0, 8, 2, 1],
        ]);
    });

    it('should clamp the range to the texture', () =>
    {
        expect(boxes(-4, 3, 8, 4)).toEqual([[0, 0, 0, 3, 1, 1]]);
        expect(boxes(30, 100, 8, 4)).toEqual([[6, 3, 0, 2, 1, 1]]);
        expect(boxes(60, 100, 4, 2, 8)).toEqual([[0, 1, 7, 4, 1, 1]]);
    });

    it('should write nothing for an empty range', () =>
    {
        expect(boxes(10, 10, 8, 4)).toEqual([]);
        expect(boxes(12, 4, 8, 4)).toEqual([]);
        expect(boxes(40, 50, 8, 4)).toEqual([]);
    });

    it('should cover every layer with one box', () =>
    {
        expect(boxes(0, Infinity, 4, 2, 3)).toEqual([[0, 0, 0, 4, 2, 3]]);
    });

    it('should return one layer as one box', () =>
    {
        expect(boxes(8, 16, 4, 2, 3)).toEqual([[0, 0, 1, 4, 2, 1]]);
    });

    it('should keep a range inside one layer on that layer', () =>
    {
        expect(boxes(9, 15, 4, 2, 3)).toEqual([
            [1, 0, 1, 3, 1, 1],
            [0, 1, 1, 3, 1, 1],
        ]);
    });

    it('should split a range across layers into partial row, rows, whole layers, rows and partial row', () =>
    {
        expect(boxes(3, 30, 4, 2, 4)).toEqual([
            [3, 0, 0, 1, 1, 1],
            [0, 1, 0, 4, 1, 1],
            [0, 0, 1, 4, 2, 2],
            [0, 0, 3, 4, 1, 1],
            [0, 1, 3, 2, 1, 1],
        ]);
    });
});
