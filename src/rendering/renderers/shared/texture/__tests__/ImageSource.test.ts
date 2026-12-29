import { ImageSource } from '../sources/ImageSource';

describe('ImageSource', () =>
{
    it('should be garbage collected by default', () =>
    {
        const source = new ImageSource({ resource: document.createElement('canvas') });

        expect(source.autoGarbageCollect).toBe(true);
    });

    it('should keep the autoGarbageCollect option it is given', () =>
    {
        const resource = document.createElement('canvas');

        expect(new ImageSource({ resource, autoGarbageCollect: false }).autoGarbageCollect).toBe(false);
        expect(new ImageSource({ resource, autoGarbageCollect: true }).autoGarbageCollect).toBe(true);
    });
});
