const idCounts: Record<string, number> = Object.create(null);
const idHash: Record<string, number> = Object.create(null);

/**
 * @param value
 * @param groupId
 * @internal
 */
export function createIdFromString(value: string, groupId: string): number
{
    let id = idHash[value];

    if (id === undefined)
    {
        if (idCounts[groupId] === undefined)
        {
            idCounts[groupId] = 1;
        }

        idHash[value] = id = idCounts[groupId]++;
    }

    return id;
}

/**
 * Forget the id recorded for `value`, so the string itself stops being reachable.
 * @param value - the string whose cached id is dropped
 * @internal
 */
export function removeIdFromString(value: string): void
{
    delete idHash[value];
}
