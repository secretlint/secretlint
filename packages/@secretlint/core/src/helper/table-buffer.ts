/**
 * Create the memory of a table. Threads that get the table see the same memory, so it is not copied.
 * It is a normal buffer where the platform has no shared memory, such as a web page without cross-origin isolation.
 */
export const createTableBuffer = (byteLength: number): ArrayBufferLike => {
    return typeof SharedArrayBuffer === "undefined" ? new ArrayBuffer(byteLength) : new SharedArrayBuffer(byteLength);
};
