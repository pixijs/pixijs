import { GraphicsPath } from '../path/GraphicsPath';
import { calculatePathArea, extractSubpaths } from '../svg/utils/pathOperations';

describe('pathOperations', () =>
{
    describe('extractSubpaths', () =>
    {
        const extract = (pathData: string) => extractSubpaths(pathData)
            .map((subpath) => subpath.instructions.map(({ action, data }) => [action, ...data]));

        it('should split path data on Move commands', () =>
        {
            expect(extract('M 10 10 L 20 20 M 30 30 L 40 40')).toEqual([
                [['moveTo', 10, 10], ['lineTo', 20, 20]],
                [['moveTo', 30, 30], ['lineTo', 40, 40]],
            ]);
        });

        it('should start a relative Move command from the end of the previous subpath', () =>
        {
            expect(extract('M 10 10 L 20 20 m 5 5 L 15 15')).toEqual([
                [['moveTo', 10, 10], ['lineTo', 20, 20]],
                [['moveTo', 25, 25], ['lineTo', 15, 15]],
            ]);
        });

        it('should start a relative Move command from the start of the previous subpath when it is closed', () =>
        {
            expect(extract('M 10 10 h 20 v 20 z m 5 5 h 10')).toEqual([
                [['moveTo', 10, 10], ['lineTo', 30, 10], ['lineTo', 30, 30], ['closePath']],
                [['moveTo', 15, 15], ['lineTo', 25, 15]],
            ]);
        });

        it('should return no subpaths for empty path data', () =>
        {
            expect(extractSubpaths('')).toEqual([]);
        });

        it('should handle single subpath', () =>
        {
            expect(extractSubpaths('M 10 10 L 20 20 L 30 30 Z')).toHaveLength(1);
        });
    });

    describe('calculatePathArea', () =>
    {
        it('should calculate bounding box area correctly', () =>
        {
            const pathData = 'M 0 0 L 10 0 L 10 10 L 0 10 Z';
            const result = calculatePathArea(new GraphicsPath(pathData));

            expect(result).toBe(100); // 10x10 square
        });

        it('should handle paths with decimal coordinates', () =>
        {
            const pathData = 'M 0.5 0.5 L 10.5 0.5 L 10.5 10.5 L 0.5 10.5 Z';
            const result = calculatePathArea(new GraphicsPath(pathData));

            expect(result).toBe(100); // 10x10 square
        });

        it('should return 0 for insufficient coordinates', () =>
        {
            const pathData = 'M 0 0';
            const result = calculatePathArea(new GraphicsPath(pathData));

            expect(result).toBe(0);
        });

        it('should return 0 for empty path data', () =>
        {
            const pathData = '';
            const result = calculatePathArea(new GraphicsPath(pathData));

            expect(result).toBe(0);
        });

        it('should handle negative coordinates', () =>
        {
            const pathData = 'M -5 -5 L 5 -5 L 5 5 L -5 5 Z';
            const result = calculatePathArea(new GraphicsPath(pathData));

            expect(result).toBe(100); // 10x10 square
        });

        it('should measure relative commands from the current point', () =>
        {
            const pathData = 'M 100 100 h 10 v 10 h -10 z';
            const result = calculatePathArea(new GraphicsPath(pathData));

            expect(result).toBe(100); // 10x10 square
        });
    });
});
