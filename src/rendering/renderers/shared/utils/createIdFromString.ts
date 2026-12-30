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
 * Releases a cached string key from the id map so its string can be garbage collected.
 * @param value
 * @internal
 */
export function releaseIdFromString(value: string): void
{
    delete idHash[value];
}
