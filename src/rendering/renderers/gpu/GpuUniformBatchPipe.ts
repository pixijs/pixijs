import { ExtensionType } from '../../../extensions/Extensions';
import { Buffer } from '../shared/buffer/Buffer';
import { BufferResource } from '../shared/buffer/BufferResource';
import { BufferUsage } from '../shared/buffer/const';
import { UboBatch } from './buffer/UboBatch';
import { BindGroup } from './shader/BindGroup';

import type { UniformGroup } from '../shared/shader/UniformGroup';
import type { WebGPURenderer } from './WebGPURenderer';

const minUniformOffsetAlignment = 128;// 256 / 2;
const buffersPerBatch = 256 / minUniformOffsetAlignment;

/** @internal */
export class GpuUniformBatchPipe
{
    /** @ignore */
    public static extension = {
        type: [
            ExtensionType.WebGPUPipes,
        ],
        name: 'uniformBatch',
    } as const;

    private _renderer: WebGPURenderer;

    private _bindGroupHash: Record<number, BindGroup> = Object.create(null);

    // A frame that fills a batch carries on in the next one. A batch can't grow instead, because the draws
    // already recorded in the frame are bound to its buffers.
    private _batches: UboBatch[] = [];
    private _batchIndex = 0;

    // each batch has `buffersPerBatch` buffers
    private _buffers: Buffer[] = [];

    private _bindGroups: BindGroup[] = [];
    private _bufferResources: BufferResource[] = [];

    constructor(renderer: WebGPURenderer)
    {
        this._renderer = renderer;

        this._addBatch();
    }

    private _addBatch()
    {
        const batch = new UboBatch({ minUniformOffsetAlignment });

        this._batches.push(batch);

        for (let i = 0; i < buffersPerBatch; i++)
        {
            this._buffers.push(new Buffer({
                data: batch.data,
                usage: BufferUsage.UNIFORM | BufferUsage.COPY_DST,
            }));
        }
    }

    public renderEnd()
    {
        this._uploadBindGroups();
        this._resetBindGroups();
    }

    private _resetBindGroups()
    {
        this._bindGroupHash = Object.create(null);

        for (let i = 0; i <= this._batchIndex; i++)
        {
            this._batches[i].clear();
        }

        this._batchIndex = 0;
    }

    /** Returns the batch that takes the next group, starting another one if the current one is full. */
    private _getBatch(): UboBatch
    {
        if (this._batches[this._batchIndex].isFull)
        {
            this._batchIndex++;

            if (this._batchIndex === this._batches.length) this._addBatch();
        }

        return this._batches[this._batchIndex];
    }

    /**
     * Returns the index of a group across all batches.
     * @param offset - the byte offset of the group in the current batch
     */
    private _getGroupIndex(offset: number): number
    {
        return (this._batchIndex * this._batches[0].maxGroups) + (offset / minUniformOffsetAlignment);
    }

    // just works for single bind groups for now
    public getUniformBindGroup(group: UniformGroup<any>, duplicate: boolean): BindGroup
    {
        if (!duplicate && this._bindGroupHash[group.uid])
        {
            return this._bindGroupHash[group.uid];
        }

        this._renderer.ubo.ensureUniformGroup(group);

        const data = group.buffer.data as Float32Array;

        const batch = this._getBatch();
        const offset = batch.addEmptyGroup(data.length);

        this._renderer.ubo.syncUniformGroup(group, batch.data, offset / 4);

        this._bindGroupHash[group.uid] = this._getBindGroup(this._getGroupIndex(offset));

        return this._bindGroupHash[group.uid];
    }

    public getUboResource(group: UniformGroup<any>): BufferResource
    {
        this._renderer.ubo.updateUniformGroup(group);

        const data = group.buffer.data as Float32Array;

        const offset = this._getBatch().addGroup(data);

        return this._getBufferResource(this._getGroupIndex(offset));
    }

    public getArrayBindGroup(data: Float32Array): BindGroup
    {
        const offset = this._getBatch().addGroup(data);

        return this._getBindGroup(this._getGroupIndex(offset));
    }

    public getArrayBufferResource(data: Float32Array): BufferResource
    {
        const offset = this._getBatch().addGroup(data);

        return this._getBufferResource(this._getGroupIndex(offset));
    }

    private _getBufferResource(index: number): BufferResource
    {
        if (!this._bufferResources[index])
        {
            const maxGroups = this._batches[0].maxGroups;
            const batchIndex = Math.floor(index / maxGroups);
            const indexInBatch = index % maxGroups;

            const buffer = this._buffers[(batchIndex * buffersPerBatch) + (indexInBatch % buffersPerBatch)];

            this._bufferResources[index] = new BufferResource({
                buffer,
                offset: Math.floor(indexInBatch / buffersPerBatch) * 256,
                size: minUniformOffsetAlignment
            });
        }

        return this._bufferResources[index];
    }

    private _getBindGroup(index: number): BindGroup
    {
        if (!this._bindGroups[index])
        {
            // even!
            const bindGroup = new BindGroup({
                0: this._getBufferResource(index),
            });

            this._bindGroups[index] = bindGroup;
        }

        return this._bindGroups[index];
    }

    private _uploadBindGroups()
    {
        for (let i = 0; i <= this._batchIndex; i++)
        {
            this._uploadBatch(i);
        }
    }

    private _uploadBatch(batchIndex: number)
    {
        const bufferSystem = this._renderer.buffer;
        const batch = this._batches[batchIndex];
        const firstBufferIndex = batchIndex * buffersPerBatch;

        const firstBuffer = this._buffers[firstBufferIndex];

        firstBuffer.update(batch.byteIndex);

        bufferSystem.updateBuffer(firstBuffer);

        // the other buffers hold the data from byte 128 on, so slots that start between 256-byte boundaries can
        // be bound. The loop writes them from the CPU copy, because a GPU copy needs its own command buffer
        // submitted ahead of the frame's.
        const data = batch.data;
        const size = batch.byteIndex - minUniformOffsetAlignment;

        // a render that draws only batched sprites fills slot 0 alone, so the other buffers need nothing
        if (size <= 0) return;

        for (let i = 1; i < buffersPerBatch; i++)
        {
            this._renderer.gpu.device.queue.writeBuffer(
                bufferSystem.getGPUBuffer(this._buffers[firstBufferIndex + i]),
                0,
                data.buffer,
                data.byteOffset + minUniformOffsetAlignment,
                size
            );
        }
    }

    public destroy()
    {
        for (let i = 0; i < this._bindGroups.length; i++)
        {
            this._bindGroups[i]?.destroy();
        }

        this._bindGroups = null;
        this._bindGroupHash = null;

        for (let i = 0; i < this._buffers.length; i++)
        {
            this._buffers[i].destroy();
        }
        this._buffers = null;

        for (let i = 0; i < this._bufferResources.length; i++)
        {
            this._bufferResources[i].destroy();
        }

        this._bufferResources = null;

        for (let i = 0; i < this._batches.length; i++)
        {
            this._batches[i].destroy();
        }

        this._batches = null;

        this._renderer = null;
    }
}
