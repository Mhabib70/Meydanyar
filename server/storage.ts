import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

export function isS3Configured(): boolean {
  return Boolean(
    process.env.S3_BUCKET?.trim() &&
    process.env.AWS_ACCESS_KEY_ID?.trim() &&
    process.env.AWS_SECRET_ACCESS_KEY?.trim() &&
    process.env.AWS_REGION?.trim()
  );
}

function getS3Client(): S3Client {
  const endpoint = process.env.S3_ENDPOINT?.trim();
  return new S3Client({
    region: process.env.AWS_REGION!.trim(),
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID!.trim(),
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!.trim(),
    },
    ...(endpoint ? { endpoint, forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== 'false' } : {}),
  });
}

export async function putS3Object(key: string, body: Buffer, contentType: string): Promise<void> {
  if (!isS3Configured()) throw new Error('S3 is not configured');
  await getS3Client().send(new PutObjectCommand({
    Bucket: process.env.S3_BUCKET!.trim(),
    Key: key,
    Body: body,
    ContentType: contentType,
    CacheControl: 'public, max-age=86400',
  }));
}

export async function getS3Object(key: string): Promise<{ body: Buffer; contentType: string }> {
  if (!isS3Configured()) throw new Error('S3 is not configured');
  const object = await getS3Client().send(new GetObjectCommand({
    Bucket: process.env.S3_BUCKET!.trim(),
    Key: key,
  }));
  if (!object.Body) throw new Error('S3 object has no body');
  const bytes = await object.Body.transformToByteArray();
  return {
    body: Buffer.from(bytes),
    contentType: object.ContentType || 'application/octet-stream',
  };
}
