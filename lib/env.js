const MOCK = process.env.LOCAL_MOCK === '1';
export const hasClerk = MOCK || !!(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY);
export const hasBlob = MOCK || !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
