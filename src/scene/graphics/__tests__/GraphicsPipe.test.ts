import { BitmapTextPipe } from '../../text-bitmap/GpuBitmapTextPipe';
import { Graphics } from '../shared/Graphics';
import { GraphicsPipe } from '../shared/GraphicsPipe';

import type { BitmapText } from '../../text-bitmap/BitmapText';
import type { InstructionSet } from '~/rendering/renderers/shared/instructions/InstructionSet';
import type { Renderer } from '~/rendering/renderers/types';

describe('GraphicsPipe render validation', () =>
{
    function setup()
    {
        const gpuContext = { isBatchable: false, batches: [] as unknown[] };
        const renderer = {
            uid: 1,
            runners: { contextChange: { add: jest.fn() } },
            gc: { addResourceHash: jest.fn(), now: 0 },
            graphicsContext: {
                getGpuContext: () => gpuContext,
                updateGpuContext: () => gpuContext,
            },
            renderPipes: {
                batch: {
                    break: jest.fn(),
                    addToBatch: jest.fn(),
                },
            },
        } as unknown as Renderer;
        const pipe = new GraphicsPipe(renderer, { contextChange: jest.fn() } as any);
        const instructionSet = { add: jest.fn() } as unknown as InstructionSet;

        return { gpuContext, instructionSet, pipe, renderer };
    }

    it('keeps a non-batched graphics stable when its batchability does not change', () =>
    {
        const { instructionSet, pipe } = setup();
        const graphics = new Graphics();

        pipe.addRenderable(graphics, instructionSet);

        expect(pipe.validateRenderable(graphics)).toBe(false);

        graphics.destroy();
    });

    it('asks for a rebuild when a non-batched graphics becomes batchable', () =>
    {
        const { gpuContext, instructionSet, pipe } = setup();
        const graphics = new Graphics();

        pipe.addRenderable(graphics, instructionSet);
        gpuContext.isBatchable = true;

        expect(pipe.validateRenderable(graphics)).toBe(true);

        pipe.addRenderable(graphics, instructionSet);
        gpuContext.isBatchable = false;

        expect(pipe.validateRenderable(graphics)).toBe(true);

        graphics.destroy();
    });

    it('keeps BitmapText text changes marked for rebuild', () =>
    {
        const { renderer } = setup();
        const validateGraphics = jest.fn((): boolean => false);

        Object.assign(renderer.renderPipes, {
            graphics: { validateRenderable: validateGraphics },
        });

        const pipe = new BitmapTextPipe(renderer);
        const bitmapText = {
            _didTextUpdate: true,
            _gpuData: { [renderer.uid]: {} },
        } as unknown as BitmapText;

        expect(pipe.validateRenderable(bitmapText)).toBe(true);

        bitmapText._didTextUpdate = false;

        expect(pipe.validateRenderable(bitmapText)).toBe(false);
        expect(validateGraphics).toHaveBeenCalledTimes(1);
    });
});
