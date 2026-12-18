import CheckImageBitmapWorker from 'worker:./checkImageBitmap.worker.ts';
import LoadImageBitmapWorker from 'worker:./loadImageBitmap.worker.ts';

import type { TextureSourceOptions } from '../../../rendering/renderers/shared/texture/sources/TextureSource';
import type { ResolvedAsset } from '../../types';

let UUID = 0;
let MAX_WORKERS: number;

type LoadImageBitmapResult = {
    data?: ImageBitmap,
    error?: Error,
    uuid: number,
    id: string,
};

/** @internal */
class WorkerManagerClass
{
    /**
     * Hash map storing resolve/reject functions for pending worker requests.
     * Keyed by UUID to match responses with their corresponding promises.
     */
    private _resolveHash: {
        [key: string]: {
            resolve: (...param: any[]) => void;
            reject: (...param: any[]) => void;
            /** The worker running this request, so it can be terminated on timeout or reset. */
            worker: Worker;
            /** Timer that reclaims the worker if the request stalls, if a timeout was set. */
            timeoutId?: ReturnType<typeof setTimeout>;
            /** The URL being loaded, for timeout error messages. */
            src: string;
        }
    };
    /** Pool of available workers ready for use */
    private readonly _workerPool: Worker[];
    /** Queue of pending work items waiting for available workers */
    private readonly _queue: {
        id: string;
        arguments: any[];
        resolve: (...param: any[]) => void;
        reject: (...param: any[]) => void;
        /** Milliseconds after which a stalled request is aborted, 0 means no timeout. */
        timeout: number;
    }[];

    /** Whether the worker manager has been initialized */
    private _initialized = false;

    /** Current number of created workers (used to enforce MAX_WORKERS limit) */
    private _createdWorkers = 0;
    /** Cached promise for ImageBitmap support check */
    private _isImageBitmapSupported?: Promise<boolean>;

    constructor()
    {
        this._workerPool = [];
        this._queue = [];

        this._resolveHash = {};
    }

    /**
     * Checks if ImageBitmap is supported in the current environment.
     *
     * This method uses a dedicated worker to test ImageBitmap support
     * and caches the result for subsequent calls.
     * @returns Promise that resolves to true if ImageBitmap is supported, false otherwise.
     * It also resolves to false when the check worker can't be created or fails to start.
     */
    public isImageBitmapSupported(): Promise<boolean>
    {
        if (this._isImageBitmapSupported !== undefined) return this._isImageBitmapSupported;

        this._isImageBitmapSupported = new Promise((resolve) =>
        {
            let worker: Worker;

            const finish = (supported: boolean) =>
            {
                worker?.terminate();
                CheckImageBitmapWorker.revokeObjectURL();
                resolve(supported);
            };

            try
            {
                worker = new CheckImageBitmapWorker().worker;
                worker.addEventListener('message', (event: MessageEvent<boolean>) => finish(event.data));
                worker.addEventListener('error', () => finish(false));
            }
            catch (_e)
            {
                finish(false);
            }
        });

        return this._isImageBitmapSupported;
    }

    /**
     * Loads an image as an ImageBitmap using a web worker.
     * @param src - The source URL or path of the image to load
     * @param asset - Optional resolved asset containing additional texture source options
     * @param timeout - Optional time in milliseconds after which a stalled load is aborted.
     * When a load times out its worker is terminated and replaced, so a stalled fetch
     * can no longer deadlock the pool. 0 means no timeout.
     * @returns Promise that resolves to the loaded ImageBitmap
     * @example
     * ```typescript
     * const bitmap = await WorkerManager.loadImageBitmap('image.png');
     * const bitmapWithOptions = await WorkerManager.loadImageBitmap('image.png', asset);
     * ```
     */
    public loadImageBitmap(
        src: string,
        asset?: ResolvedAsset<TextureSourceOptions<any>>,
        timeout = 0,
    ): Promise<ImageBitmap>
    {
        return this._run('loadImageBitmap', [src, asset?.data?.alphaMode], timeout) as Promise<ImageBitmap>;
    }

    /**
     * Initializes the worker pool if not already initialized.
     * Currently a no-op but reserved for future initialization logic.
     */
    private async _initWorkers()
    {
        if (this._initialized) return;

        this._initialized = true;
    }

    /**
     * Gets an available worker from the pool or creates a new one if needed.
     *
     * Workers are created up to the MAX_WORKERS limit (based on navigator.hardwareConcurrency).
     * Each worker is configured with a message handler for processing results.
     * @returns Available worker or undefined if pool is at capacity and no workers are free
     */
    private _getWorker(): Worker
    {
        if (MAX_WORKERS === undefined)
        {
            MAX_WORKERS = navigator.hardwareConcurrency || 4;
        }
        let worker = this._workerPool.pop();

        if (!worker && this._createdWorkers < MAX_WORKERS)
        {
            // only create as many as MAX_WORKERS allows..
            this._createdWorkers++;
            worker = new LoadImageBitmapWorker().worker;

            worker.addEventListener('message', (event: MessageEvent) =>
            {
                // If the task was already settled (it timed out, or the manager
                // was reset) the worker was terminated and must not go back
                // into the pool.
                const stillPending = this._resolveHash[event.data.uuid] !== undefined;

                this._complete(event.data);

                if (stillPending)
                {
                    this._returnWorker(event.target as Worker);
                    this._next();
                }
            });
        }

        return worker;
    }

    /**
     * Returns a worker to the pool after completing a task.
     * @param worker - The worker to return to the pool
     */
    private _returnWorker(worker: Worker)
    {
        this._workerPool.push(worker);
    }

    /**
     * Handles completion of a worker task by resolving or rejecting the corresponding promise.
     * @param data - Result data from the worker containing uuid, data, and optional error
     */
    private _complete(data: LoadImageBitmapResult): void
    {
        const entry = this._resolveHash[data.uuid];

        if (!entry)
        {
            // this can happen if the worker manager is reset before a task completes
            return;
        }

        if (entry.timeoutId !== undefined)
        {
            clearTimeout(entry.timeoutId);
        }

        if (data.error !== undefined)
        {
            entry.reject(data.error);
        }
        else
        {
            entry.resolve(data.data);
        }

        delete this._resolveHash[data.uuid];
    }

    /**
     * Aborts a stalled worker task: rejects its promise, terminates the worker
     * and frees its pool slot so queued work can proceed with a fresh worker.
     * Called when a task's timeout fires. Does nothing if the task already settled.
     * @param uuid - The UUID of the stalled task
     */
    private _timeoutTask(uuid: number): void
    {
        const entry = this._resolveHash[uuid];

        if (!entry) return;

        delete this._resolveHash[uuid];

        entry.reject(new Error(
            `[WorkerManager.loadImageBitmap] Timed out loading ${entry.src}`,
        ));

        entry.worker.terminate();
        this._createdWorkers = Math.max(0, this._createdWorkers - 1);

        this._next();
    }

    /**
     * Executes a task using the worker pool system.
     *
     * Queues the task and processes it when a worker becomes available.
     * @param id - Identifier for the type of task to run
     * @param args - Arguments to pass to the worker
     * @param timeout - Optional time in milliseconds after which a stalled task is aborted.
     * The timer starts when the task is handed to a worker, not while it waits in the queue.
     * @returns Promise that resolves with the worker's result
     */
    private async _run(id: string, args: any[], timeout = 0): Promise<any>
    {
        await this._initWorkers();
        // push into the queue...

        const promise = new Promise((resolve, reject) =>
        {
            this._queue.push({ id, arguments: args, resolve, reject, timeout });
        });

        this._next();

        return promise;
    }

    /**
     * Processes the next item in the queue if workers are available.
     *
     * This method is called after worker initialization and when workers
     * complete tasks to continue processing the queue.
     */
    private _next(): void
    {
        // nothing to do
        if (!this._queue.length) return;

        const worker = this._getWorker();

        // no workers available...
        if (!worker)
        {
            return;
        }

        const toDo = this._queue.pop();

        const id = toDo.id;
        const uuid = UUID++;

        this._resolveHash[uuid] = {
            resolve: toDo.resolve,
            reject: toDo.reject,
            worker,
            src: toDo.arguments[0],
        };

        if (toDo.timeout > 0)
        {
            this._resolveHash[uuid].timeoutId = setTimeout(() => this._timeoutTask(uuid), toDo.timeout);
        }

        worker.postMessage({
            data: toDo.arguments,
            uuid,
            id,
        });
    }

    /**
     * Resets the worker manager, terminating all workers and clearing the queue.
     *
     * This method:
     * - Terminates all active workers
     * - Rejects all pending promises with an error
     * - Clears all internal state
     * - Resets initialization flags
     *
     * This should be called when the worker manager is no longer needed
     * to prevent memory leaks and ensure proper cleanup.
     * @example
     * ```typescript
     * // Clean up when shutting down
     * WorkerManager.reset();
     * ```
     */
    public reset(): void
    {
        // Terminate all workers, idle and busy alike. A worker stuck on a
        // stalled fetch is popped out of the pool, so it has to be terminated
        // here too or it leaks in the background forever.
        this._workerPool.forEach((worker) => worker.terminate());
        this._workerPool.length = 0;

        // Reject pending promises
        Object.values(this._resolveHash).forEach((entry) =>
        {
            if (entry.timeoutId !== undefined)
            {
                clearTimeout(entry.timeoutId);
            }

            entry.worker.terminate();
            entry.reject?.(new Error('WorkerManager has been reset before completion'));
        });
        this._resolveHash = {};

        // Reject anything still waiting for a worker, or those promises hang forever.
        this._queue.forEach(({ reject }) =>
        {
            reject?.(new Error('WorkerManager has been reset before completion'));
        });
        this._queue.length = 0;

        this._initialized = false;
        this._createdWorkers = 0;
    }
}

/**
 * Manages a pool of web workers for loading ImageBitmap objects asynchronously.
 *
 * This class provides a thread-safe way to load images using web workers,
 * automatically managing worker creation, pooling, and cleanup. It supports
 * checking ImageBitmap support and queuing multiple load requests.
 *
 * > [!IMPORTANT] You should not need to use this class directly
 * > However, you can call `WorkerManager.reset()` to clean up all workers when they are no longer needed.
 * @category assets
 * @advanced
 */
const WorkerManager = new WorkerManagerClass();

export {
    WorkerManager,
};
