import { ViewableBuffer } from '../data/ViewableBuffer';

describe('ViewableBuffer', () =>
{
    const types = {
        int8: Int8Array,
        uint8: Uint8Array,
        int16: Int16Array,
        uint16: Uint16Array,
        int32: Int32Array,
        uint32: Uint32Array,
        float32: Float32Array,
    };

    it.each(Object.entries(types))('should return a view of type %s', (type, ViewType) =>
    {
        const buffer = new ViewableBuffer(16);
        const view = buffer.view(type);

        expect(view).toBeInstanceOf(ViewType);
        expect(view.buffer).toBe(buffer.rawBinaryData);
        expect(view.length).toBe(16 / ViewableBuffer.sizeOf(type));
        expect(buffer.view(type)).toBe(view);
    });

    it('should share the data between uint16View and the other views', () =>
    {
        const buffer = new ViewableBuffer(4);

        buffer.uint16View[1] = 0xffff;

        expect(buffer.int16View[1]).toBe(-1);
        expect([...buffer.uint8View]).toEqual([0, 0, 255, 255]);
    });
});
