import {
  S3Client,
  ListPartsCommand,
  CopyObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { storageConfig } from './media-config.mjs'

export function connectStorage(env, expected) {
  const { provider, bucket: Bucket, ...options } = storageConfig(env)
  if (provider !== expected)
    throw Error('Storage provider mismatch. Check STORAGE_PROVIDER before continuing.')
  const s3 = new S3Client({
    ...options,
    forcePathStyle: true,
    maxAttempts: 2,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    requestHandler: { connectionTimeout: 5000, requestTimeout: 30000 },
  })
  const send = (Command, params = {}) => s3.send(new Command({ Bucket, ...params }))
  const sign = (Command, params) =>
    getSignedUrl(s3, new Command({ Bucket, ...params }), {
      expiresIn: 300,
      signableHeaders: new Set(['content-type', 'content-length']),
    })
  return {
    close: () => s3.destroy(),
    async prepare() {
      if (provider !== 'minio')
        throw Error('Create private R2 buckets in the Cloudflare dashboard.')
      try {
        await send(HeadBucketCommand)
      } catch (e) {
        if (e.$metadata?.httpStatusCode !== 404) throw e
        await send(CreateBucketCommand)
      }
    },
    putUrl: (Key, ContentType, ContentLength) =>
      sign(PutObjectCommand, { Key, ContentType, ContentLength }),
    getUrl: (Key) => getSignedUrl(s3, new GetObjectCommand({ Bucket, Key }), { expiresIn: 1800 }),
    read: (Key) => send(GetObjectCommand, { Key }),
    save: (Key, Body, ContentType, ContentLength) =>
      send(PutObjectCommand, { Key, Body, ContentType, ContentLength }),
    copy: (key, Key, etag) =>
      send(CopyObjectCommand, {
        Key,
        CopySource: Bucket + '/' + key,
        CopySourceIfMatch: etag,
      }),
    async listParts(Key, UploadId) {
      const { Parts = [], IsTruncated } = await send(ListPartsCommand, { Key, UploadId })
      if (IsTruncated) throw Error('Unexpected extra parts')
      return Parts
    },
    head: (Key) => send(HeadObjectCommand, { Key }),
    remove: (Key) => send(DeleteObjectCommand, { Key }),
    async begin(Key, ContentType) {
      const { UploadId } = await send(CreateMultipartUploadCommand, { Key, ContentType })
      return UploadId
    },
    partUrl: (Key, UploadId, PartNumber, ContentLength) =>
      sign(UploadPartCommand, { Key, UploadId, PartNumber, ContentLength }),
    finish: (Key, UploadId, Parts) =>
      send(CompleteMultipartUploadCommand, { Key, UploadId, MultipartUpload: { Parts } }),
    abort: (Key, UploadId) => send(AbortMultipartUploadCommand, { Key, UploadId }),
  }
}

export function localStorage() {
  const provider = process.env.STORAGE_PROVIDER
  if (provider === 'r2' && !process.env.R2_BUCKET?.endsWith('-test'))
    throw Error('An emulator may only target an isolated bucket ending in -test.')
  return connectStorage(process.env, provider)
}
